// module/combat/mount.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Верховые тесты (корбук стр. 477-478): Поворот, Занос, Трудный Ландшафт
//  верхом, удержание в седле, выпадение, Уклонение верхом, ремонт байка.
//
//  Пороги и таблицы сюда не пишутся — они в rules/mount.mjs, который живёт без
//  Foundry и проверяется тестами. Здесь только броски, карточки и правки
//  документов.
//
//  Тесты «чтобы удержаться в седле» бывают трёх разных видов, и книга это
//  различает: после неудачного поворота — тест A с поправкой поворота, после
//  провала ландшафта — тест НАВЫКА управления (Survival+0 или Operate−10), а
//  при Крит. Эффекте, падении или смерти скакуна — Acrobatics с поправкой по
//  скорости. Все три собраны в одну функцию `saddleTest` с разным `kind`,
//  потому что различаются они только порогом: последствие у всех одно.
//
//  Авто-встречный чекбокс/делегирование (wdbc-j814/wdbc-uez7) в эти диалоги
//  сознательно НЕ перенесены (wdbc-qc6d): все верховые тесты — Навык
//  управления/Ловкость/Акробатика самого rider против фиксированного порога
//  (Ландшафт/Занос/Седло), без стороннего актора с симметричным Навыком на
//  другом конце — авто-резолву опонента через skillTotal/characteristics тут
//  нечего считать. «Удержаться в седле» уже и так открывается кнопкой в
//  чат-карточке (wh-saddle-btn, hooks.mjs), доступной владельцу всадника или
//  ГМ — тот же результат, что делегирование даёт для Лечения, только не
//  требует отдельного механизма.
// ════════════════════════════════════════════════════════════════════════════

import { autoTestMods } from "../rules/roll-mods.mjs";
import { _degWord, _hitWord, _leftoverSuccessPhrase, negatedHits, esc } from "../helpers/utils.mjs";
import { addEvasionSurplus } from "./evasion-pool.mjs";
import { spendReaction, spendActionPoints, canSpendActionPoints }  from "./action-economy.mjs";
import { DRAGON_KNIGHT_FLAG, dragonKnightValue, dragonKnightEvasionBonus } from "../rules/dragon-knight.mjs";
import { _noReactionCard } from "./defense.mjs";
import { defenceRerollsFor, defenceRerollSectionHtml, defenceTestFlagsFor } from "../rules/defence-reroll.mjs";
import { avoidanceVerdict } from "./full-attack-lock.mjs";
import { rollIcon }      from "../constants/roll-icons.mjs";
import { postTestCard, rollStatLine } from "../helpers/test-card.mjs";
import { statusApplyFields } from "./status-resist.mjs";
import { fallDamageSectionHtml } from "./fall-damage.mjs";
import { SKILL_RANKS }   from "../constants/characteristics.mjs";
import { criticalOutcome, testOutcome } from "../rules/roll-outcome.mjs";
import { resolveKindOutcome } from "../rules/kind-outcome.mjs";
import { cardFailUndo } from "../rules/fail-undo.mjs";
import { combinedThreshold } from "../rules/test-kind.mjs";
import { actorsInPlay } from "../rules/psy-casters.mjs";
import { testKindHtml, diceModeHtml, critLineHtml, readTestKind, readDiceChoice,
         mergeReroll, wireTestKindLive, rollD100WithReroll } from "../rules/test-kind-widget.mjs";
import {
  MOUNT_SPEEDS, MOUNT_SKID, MOUNT_TERRAIN_MOD, STAY_MOD, BIKE_REPAIR, SELECTIVE_MODS,
  mountTraits, isBike, riderControl, testMod, turnOptions, skidInfo,
  fallFromSaddle, bladesProfile, acrobaticsStayMod, spliceBonus, hasTalent, passengerCount,
  hitTarget, mountSpd, mountSelectiveMod, mountControlSkill, skillValue, BLADES_TIER_USES,
  mountAutoTerrain, trotApplies, mountSenseTerrainBonus, ironMountLimit, ironMountArmor, isPossessed, mountTestContext } from "../rules/mount.mjs";

const sgn = n => `${n >= 0 ? "+" : ""}${n}`;

/** Скакун этого всадника — документ по ссылке, что хранит сам всадник. */
export async function mountOf(rider) {
  const uuid = rider?.system?.mount?.uuid;
  if (!uuid) return null;
  return await fromUuid(uuid).catch(() => null);
}

/** Скорость скакуна в текущем Ходу; неизвестное значение считаем стоянкой. */
export function speedKeyOf(rider) {
  const key = rider?.system?.mount?.speed;
  return key in MOUNT_SPEEDS ? key : "still";
}

/**
 * Один бросок d100 против порога: степени считаются как везде в системе.
 * Крит (натуральные 1-5/96-100, стр. 25) — общий диапазон без расширения
 * правилом: верховые тесты не сводятся к одному ключу Навыка/Характеристики
 * (то Навык управления, то A, то смешанный тест), поэтому здесь — базовый
 * диапазон на всех, а не resolveTest под каждый из шести разных случаев.
 * `critLine` — готовая строка карточки, пустая, если не сработало.
 */
async function rollAgainst(threshold, forcedRv = null) {
  const roll = await new Roll(forcedRv ? String(forcedRv) : "1d100").evaluate();
  const rv = roll.total;
  const { success: passed, deg } = testOutcome(rv, threshold);
  const critLine = critLineHtml(criticalOutcome(rv));
  return { roll, rv, passed, deg, critLine };
}

/** Список поправок в подпись порога: «навык +10, Манёвренный +20». */
const modLine = parts => parts.filter(p => p.value).map(p => `${p.label} ${sgn(p.value)}`).join(", ");

/**
 * Адаптер `val(selector)` для rules/test-kind-widget.mjs поверх jQuery-обёртки
 * старого `Dialog` — тот же приём, что в sheets/tabs/disorders.mjs.
 */
function valOf(html) {
  return sel => { const v = html.find(sel).val(); return v === undefined ? null : v; };
}

/** Адаптер `checked(selector)` — независимые галочки Вида теста (стр. 25-26,
 *  wdbc-y9i8), .val() чекбокса даёт статичный "on", не текущее состояние. */
function checkedOf(html) {
  return sel => !!html.find(sel).prop("checked");
}

/**
 * Полный конвейер Вида теста для верховых тестов, куда его раскатали (Поворот,
 * Занос, Ландшафт, Седло, Ремонт байка). Бросок + Комбинированный/Расширенный/
 * Встречный/Крит — как у остальных раскатанных диалогов, через
 * rules/kind-outcome.mjs::resolveKindOutcome. `baseEff` — уже посчитанный
 * порог теста ДО Сложности (её добавляет сюда).
 */
async function rollWithKind(actor, baseEff, tk, ctx) {
  const reroll = tk.reroll || null;
  // testMod правил («+10 к Survival» и т.п.) — в Порог ДО броска, как у Страха
  // (combat/fear.mjs): исход один только читал правила после броска (dbc-258).
  const ruleMods = autoTestMods(actor, ctx);
  const { roll, rv, rerollNote } = await rollD100WithReroll(reroll);
  const outcome = await resolveKindOutcome(actor, {
    baseEff: baseEff + (tk.difficulty || 0) + ruleMods.total, rv,
    combined: tk.combined, extended: tk.extended, opposed: tk.opposed, ctx
  });
  return { roll, rv, rerollNote, outcome, ruleMods };
}

/**
 * Публикация верховой карточки — общий сборщик helpers/test-card.mjs
 * (wdbc-kuun): `card` — набор полей testCardHtml (шапка, Порог, свои строки,
 * бросок, переброс, крит, исход, свои блоки). Звук кубика — только когда
 * бросок действительно был, как и раньше.
 */
async function postCard(actor, card, rolls = [], outcome = null, extraFlags = null) {
  // Откат последствий провала (Шок Инфернальной Воли и т.п.) — во флаг карточки, чтобы переброс за Очко и
  // «Провал → успех» могли его снять (rules/fail-undo.mjs, task-e30b).
  const failUndo = cardFailUndo(actor, outcome?.failUndo);
  // extraFlags — флаги переброса защиты (rules/defence-reroll.mjs::defenceTestFlagsFor).
  const flags = { "warhammer-dbc": { ...(extraFlags?.["warhammer-dbc"] ?? {}), ...(failUndo ? { failUndo } : {}) } };
  await postTestCard(actor, card, { rolls, sound: rolls.length > 0,
    ...(Object.keys(flags["warhammer-dbc"]).length ? { flags } : {}) });
}

// ── Кто и на чём едет ─────────────────────────────────────────────────────

/**
 * Общий сбор: всадник, скакун, его Черты, значение Навыка управления и текущая
 * скорость. Возвращает null и ругается в интерфейс, если ехать не на чем —
 * каждому диалогу иначе пришлось бы повторять одну и ту же проверку.
 */
async function mountContext(rider) {
  const mount = await mountOf(rider);
  if (!mount) {
    ui.notifications.warn("⚠️ Персонаж не верхом: скакун не выбран на панели «ВЕРХОМ».");
    return null;
  }
  const traits  = mountTraits(mount);
  const control = riderControl(rider, mount, traits);
  const riders  = actorsInPlay();
  return {
    mount, traits, control,
    speedKey: speedKeyOf(rider),
    passengers: passengerCount(mount, riders),
    bike: isBike(mount)
  };
}

// ── Поворот (стр. 477) ────────────────────────────────────────────────────

export async function showTurnDialog(rider) {
  const ctx = await mountContext(rider);
  if (!ctx) return;
  const { mount, control, speedKey, passengers } = ctx;

  const turns = turnOptions(speedKey, rider, mount, { passengers, traits: ctx.traits });
  const speedLabel = MOUNT_SPEEDS[speedKey].label;

  const rows = turns.options.map((o, i) => {
    const label = o.needsTest
      ? `${o.angle}° — тест ${control.label} ${sgn(o.mod)}`
      : `${o.angle}° — без теста${o.action === "half" ? " (полудействие)" : o.action === "free" ? " (свободное действие)" : ""}`;
    return `<option value="${i}">${label}</option>`;
  }).join("");

  const manNote = turns.manoeuvreParts.length
    ? `<div class="atk-range-info" style="font-size:0.82em;">Маневрирование: ${modLine(turns.manoeuvreParts)}</div>` : "";

  new Dialog({
    title: `Поворот — ${mount.name}`,
    content: `
      <form class="wh-vehicle-dialog" style="padding:6px;">
        <div class="atk-dlg-header"><span class="atk-weapon-name">${esc(mount.name)}</span>
          <span style="opacity:.7">(${speedLabel})</span></div>
        <div class="atk-dlg-row"><label>Угол:</label><select id="mt-angle">${rows}</select></div>
        <div class="atk-dlg-row"><label>Доп. мод:</label><input id="mt-mod" type="number" value="0"/></div>
        ${manNote}
        <div class="atk-range-info" style="font-size:0.82em;">
          ${control.label}: <b>${control.value}</b>${control.combined ? " — Навыком не владеет, тест комбинированный" : ""}.
          При неудаче скакун поворачивает только на ${turns.fallbackAngle}°, а всадник проходит тест A.
        </div>
        ${testKindHtml({ label: "Поворот" })}
        ${diceModeHtml()}
        <div id="auto-outcome-note" class="roll-dlg-note"></div>
      </form>`,
    buttons: {
      roll: { icon: '<i class="fas fa-dice-d10"></i>', label: "Поворот!",
        callback: async html => {
          const val = valOf(html);
          const idx = parseInt(html.find("#mt-angle").val()) || 0;
          const extra = parseInt(html.find("#mt-mod").val()) || 0;
          const tk = readTestKind(val, checkedOf(html), { label: "Поворот" });
          tk.reroll = mergeReroll(null, readDiceChoice(val));
          await resolveTurn(rider, ctx, turns, idx, extra, tk);
        } },
      cancel: { label: "Отмена" }
    },
    default: "roll",
    render: html => {
      const root = html[0];
      const { updateAutoOutcomeNote } = wireTestKindLive(root, {
        actor: rider, label: "Поворот",
        getBaseEff: () => {
          const idx = parseInt(root.querySelector("#mt-angle")?.value) || 0;
          const extra = parseInt(root.querySelector("#mt-mod")?.value) || 0;
          const option = turns.options[idx];
          return control.value + (option?.mod || 0) + extra;
        }
      });
      root.querySelectorAll("#mt-angle, #mt-mod").forEach(el => el.addEventListener("input", updateAutoOutcomeNote));
    }
  }, { classes: ["dialog", "wh-attack-dialog"], width: 440 }).render(true);
}

async function resolveTurn(rider, ctx, turns, idx, extraMod, tk = { kind: "base", difficulty: 0 }) {
  const option = turns.options[idx];
  const { control, speedKey } = ctx;

  if (!option.needsTest) {
    return postCard(rider, {
      icon: rollIcon("run"), title: `Поворот — ${esc(rider.name)}`,
      outcome: `<span class="roll-success">Поворот на ${option.angle}° без теста${
        option.action === "half" ? " (полудействие)" : option.action === "free" ? " (свободное действие)" : ""}.</span>`
    });
  }

  const baseEff = control.value + option.mod + extraMod;
  const { roll, rv, rerollNote, outcome, ruleMods } = await rollWithKind(rider, baseEff, tk, mountTestContext(rider, control.info));
  const { success: passed, deg } = outcome;

  const body = passed
    ? `<div class="roll-outcome"><span class="roll-success">Успех — ${deg} ${_degWord(deg)}. Поворот на ${option.angle}°.</span></div>`
    : `<div class="roll-outcome"><span class="roll-failure">Провал — ${deg} ${_degWord(deg)}. Поворот только на ${turns.fallbackAngle}°.</span></div>
       ${saddleButton(rider, "agility", option.riderMod, `неудачный поворот на ${option.angle}°`)}`;

  await postCard(rider, {
    icon: rollIcon("run"),
    title: `Поворот на ${option.angle}°${outcome.kindLabel ? ` · ${outcome.kindLabel}` : ""} — ${esc(rider.name)}`,
    threshold: rollStatLine({
      label: control.label, base: control.value,
      parts: [`${sgn(option.mod + extraMod)} (${MOUNT_SPEEDS[speedKey].label}${turns.manoeuvreParts.length ? `, ${modLine(turns.manoeuvreParts)}` : ""})${tk.difficulty ? ` ${sgn(tk.difficulty)} (📊 Сложность)` : ""}`, ...ruleMods.parts],
      threshold: baseEff + (tk.difficulty || 0) + ruleMods.total, rv
    }),
    lines: [
      outcome.combinedLine, outcome.unnaturalLine,
      control.combined ? `<div class="roll-defense-note">Навыком не владеет — по книге это комбинированный тест с основным действием.</div>` : ""
    ],
    rerollNote, critLine: outcome.critLine,
    sections: [body, outcome.extendedLine, outcome.opposedLine]
  }, [roll], outcome);
}

// ── Занос (стр. 477) ──────────────────────────────────────────────────────

/**
 * Раньше катился сразу по клику, без диалога — тест давал только Занос
 * (стр. 477), выбирать было не из чего. Появились Вид теста/Сложность/Кубик,
 * поэтому маленький DialogV2, как у остальных раскатанных тестов без диалога
 * (Безумие, Нестабильность Демона).
 */
export async function showSkidDialog(rider) {
  const ctx = await mountContext(rider);
  if (!ctx) return;
  const { mount, control, speedKey, passengers } = ctx;
  const info = skidInfo(speedKey, rider, mount, { passengers, traits: ctx.traits });

  if (!info.allowed) {
    return ui.notifications.warn(info.blockedBySidecar
      ? "⚠️ Байк с Коляской не может совершать Занос."
      : "⚠️ Занос возможен только после Натиска или Бега.");
  }

  const baseEff = control.value + info.mod;
  const result = await foundry.applications.api.DialogV2.wait({
    window: { title: `Занос — ${mount.name}` },
    classes: ["wh-roll-dialog-window"],
    position: { width: 340 },
    content: `
      <div class="wh-skill-roll-form">
        <div class="roll-dlg-header"><span>Занос — ${esc(mount.name)}</span></div>
        <div class="roll-dlg-row"><label>${control.label}:</label><span>${control.value} ${sgn(info.mod)} = ${baseEff}</span></div>
        ${testKindHtml({ label: "Занос" })}
        ${diceModeHtml()}
        <div id="auto-outcome-note" class="roll-dlg-note"></div>
      </div>`,
    buttons: [
      {
        action: "roll", icon: "fas fa-dice-d10", label: "Занос!", default: true,
        callback: (event, button) => {
          const val = sel => button.form.querySelector(sel)?.value ?? null;
          const checked = sel => !!button.form.querySelector(sel)?.checked;
          const tk = readTestKind(val, checked, { label: "Занос" });
          tk.reroll = mergeReroll(null, readDiceChoice(val));
          return tk;
        }
      },
      { action: "cancel", label: "Отмена", callback: () => false }
    ],
    render: (event, dialog) => wireTestKindLive(dialog.element, {
      actor: rider, label: "Занос",
      getBaseEff: () => baseEff + (parseInt(dialog.element.querySelector("#test-difficulty")?.value) || 0)
    }),
    rejectClose: false
  });
  if (!result) return;

  const { roll, rv, rerollNote, outcome, ruleMods } = await rollWithKind(rider, baseEff, result, mountTestContext(rider, control.info));
  const { success: passed, deg } = outcome;

  const body = passed
    ? `<div class="roll-outcome"><span class="roll-success">Успех — ${deg} ${_degWord(deg)}. Поворот ещё на ${info.angle}°.</span></div>`
    : `<div class="roll-outcome"><span class="roll-failure">Провал — ${deg} ${_degWord(deg)}. Дополнительного поворота нет.</span></div>`;

  await postCard(rider, {
    icon: rollIcon("burst", "#ff8a3a"),
    title: `Занос${outcome.kindLabel ? ` · ${outcome.kindLabel}` : ""} — ${esc(rider.name)}`,
    threshold: rollStatLine({
      label: control.label, base: control.value,
      parts: [`${sgn(info.mod)} (Занос ${sgn(MOUNT_SKID.mod)}${info.manoeuvreParts.length ? `, ${modLine(info.manoeuvreParts)}` : ""})${result.difficulty ? ` ${sgn(result.difficulty)} (📊 Сложность)` : ""}`, ...ruleMods.parts],
      threshold: baseEff + (result.difficulty || 0) + ruleMods.total, rv
    }),
    lines: [outcome.combinedLine, outcome.unnaturalLine],
    rerollNote, critLine: outcome.critLine,
    sections: [
      body, outcome.extendedLine, outcome.opposedLine,
      `<div class="roll-allout-note">Независимо от исхода: −10 на все физические действия до начала следующего Хода.</div>`
    ]
  }, [roll], outcome);

  await rider.update({ "system.mount.skidUsed": true });
}

// ── Лезвия (X) (стр. 478) ──────────────────────────────────────────────────
//  Раз в Ход (больше — при высоком ранге Навыка управления), проезжая мимо
//  врага, всадник свободным действием пытается попасть по нему Лезвиями/
//  Шипами скакуна или байка. Лимит использований в Ход растёт с рангом:
//  Тренированное (+10) — 1 раз, Опытный (+20) — 2 (по разным целям), Ветеран
//  (+30) — 3. Ниже Тренированного способность вообще недоступна.
//
//  Схема Черты хранит X одним числом (NumberField), а книга называет его
//  «профилем» — упрощение: X читается как плоский урон типа Rending без
//  Проб., как и остальные X-рейтинги в этом файле (deflectorShield и т.п.).

export async function showBladesDialog(rider) {
  const ctx = await mountContext(rider);
  if (!ctx) return;
  const { mount, traits } = ctx;
  if (!("blades" in traits)) {
    return ui.notifications.warn("⚠️ У этого скакуна нет Черты Лезвия.");
  }

  const control  = mountControlSkill(mount, traits);
  const sv       = skillValue(rider, control);
  const maxUses  = BLADES_TIER_USES[sv.rank] || 0;
  if (maxUses === 0) {
    return ui.notifications.warn(
      `⚠️ Нужен ${control.label}+10 (Тренированное) или выше — сейчас «${SKILL_RANKS[sv.rank]?.label ?? sv.rank}».`);
  }
  const used = Number(rider.system?.mount?.bladesUsed) || 0;
  if (used >= maxUses) {
    return ui.notifications.warn(`⚠️ Лезвия уже использованы ${used} из ${maxUses} раз в этот Ход.`);
  }

  const prof     = bladesProfile(mount, traits.blades);
  const baseEff  = sv.value - 10;

  const result = await foundry.applications.api.DialogV2.wait({
    window: { title: `Лезвия — ${mount.name}` },
    classes: ["wh-roll-dialog-window"],
    position: { width: 360 },
    content: `
      <div class="wh-skill-roll-form">
        <div class="roll-dlg-header"><span>Лезвия — ${esc(mount.name)}</span></div>
        <div class="roll-dlg-row"><label>${control.label} −10:</label><span>${sv.value} − 10 = ${baseEff}</span></div>
        <div class="roll-dlg-row"><label>Использований:</label><span>${used} из ${maxUses} в этот Ход</span></div>
        ${testKindHtml({ label: "Лезвия" })}
        ${diceModeHtml()}
        <div id="auto-outcome-note" class="roll-dlg-note"></div>
      </div>`,
    buttons: [
      {
        action: "roll", icon: "fas fa-dice-d10", label: "Лезвия!", default: true,
        callback: (event, button) => {
          const val = sel => button.form.querySelector(sel)?.value ?? null;
          const checked = sel => !!button.form.querySelector(sel)?.checked;
          const tk = readTestKind(val, checked, { label: "Лезвия" });
          tk.reroll = mergeReroll(null, readDiceChoice(val));
          return tk;
        }
      },
      { action: "cancel", label: "Отмена", callback: () => false }
    ],
    render: (event, dialog) => wireTestKindLive(dialog.element, {
      actor: rider, label: "Лезвия",
      getBaseEff: () => baseEff + (parseInt(dialog.element.querySelector("#test-difficulty")?.value) || 0)
    }),
    rejectClose: false
  });
  if (!result) return;

  const { roll, rv, rerollNote, outcome, ruleMods } = await rollWithKind(rider, baseEff, result, mountTestContext(rider, control));
  const { success: passed, deg } = outcome;

  const BLADES_TYPE = { R: "rending", E: "energy", I: "impact", X: "blast" };
  const dmgRoll = passed && /d/i.test(prof.damage) ? await new Roll(prof.damage).evaluate() : null;
  const dmg = dmgRoll ? dmgRoll.total : Number(prof.damage) || 0;
  const body = passed
    ? `<div class="roll-damage-section">
        <div class="roll-outcome"><span class="roll-success">Успех — ${deg} ${_degWord(deg)}. Попадание Лезвиями, профиль <b>${esc(prof.damage)}</b> ${prof.type}, Pen ${prof.pen}${prof.props.length ? `, ${esc(prof.props.join(", "))}` : ""}${dmgRoll ? `: <b>${dmg}</b>` : ""}.</span></div>
        <div class="roll-defense-section">
          <div class="roll-section-head">Защита цели <span class="roll-head-hint">— выберите токен цели</span></div>
          <button class="wh-dodge-btn" type="button" data-extra-mod="0" data-hits-count="1" data-attacker-uuid="${rider.uuid}">
            Уклонение (как от рукопашной)
          </button>
        </div>
        <div class="roll-apply-dmg-section">
          <button class="wh-apply-dmg-btn" type="button"
            data-damage="${dmg}" data-penetration="${prof.pen}" data-damage-type="${BLADES_TYPE[prof.type] ?? "rending"}"
            data-hit-location="Торс" data-weapon-name="Лезвия" data-attacker="${esc(mount.name)}"
            data-felling="0" data-primitive="0" data-ignore-shield="0" data-warp-soak="0" data-melee="1">
            Применить урон Лезвий: <b>${dmg}</b> ${prof.type}, Pen ${prof.pen}
          </button>
        </div>
      </div>`
    : `<div class="roll-outcome"><span class="roll-failure">Провал — ${deg} ${_degWord(deg)}. Попадания нет.</span></div>`;

  await postCard(rider, {
    icon: rollIcon("blood", "#ff6b6b"),
    title: `Лезвия${outcome.kindLabel ? ` · ${outcome.kindLabel}` : ""} — ${esc(rider.name)}`,
    threshold: rollStatLine({
      label: control.label, base: sv.value,
      parts: [`−10${result.difficulty ? ` ${sgn(result.difficulty)} (📊 Сложность)` : ""}`, ...ruleMods.parts],
      threshold: baseEff + (result.difficulty || 0) + ruleMods.total, rv
    }),
    lines: [outcome.unnaturalLine],
    rerollNote, critLine: outcome.critLine,
    sections: [body, outcome.extendedLine, outcome.opposedLine]
  }, dmgRoll ? [roll, dmgRoll] : [roll], outcome);

  await rider.update({ "system.mount.bladesUsed": used + 1 });
}

// ── Трудный Ландшафт верхом (стр. 477) ────────────────────────────────────

export async function showMountTerrainDialog(rider) {
  const ctx = await mountContext(rider);
  if (!ctx) return;
  const { mount, control, traits, bike } = ctx;

  // Рыцарь Нургла (wdbc-1rno): вселение демона-скакуна Паланкина Нургла в
  // технику/скакуна даёт «автоматически проходить тесты на Трудный Ландшафт»
  // — книжная гарантия, не число сверху; теста нет вовсе, диалог не открывается.
  if (mountAutoTerrain(mount)) {
    return postCard(rider, {
      icon: rollIcon("burst", "#b0a080"),
      title: `Трудный Ландшафт верхом — ${esc(rider.name)}`,
      outcome: `<span class="roll-success">${esc(mount.name)} одержим демоном Рыцаря Нургла — Трудный Ландшафт проходится автоматически, тест не нужен.</span>`
    });
  }

  // Рысь (стр. 112): «Когда он двигается не более SPD в Ход, скакун или байк
  // игнорируют Трудный Ландшафт» — на скорости «без движения»/«полудвижение»
  // (rules/mount.mjs::trotApplies) теста нет вовсе, как у автопрохода Рыцаря
  // Нургла выше. Скорость — ручной переключатель панели ВЕРХОМ, не измеренный
  // путь: честность «не больше SPD за Ход» остаётся за столом.
  if (trotApplies(rider, speedKeyOf(rider))) {
    return postCard(rider, {
      icon: rollIcon("burst", "#b0a080"),
      title: `Трудный Ландшафт верхом — ${esc(rider.name)}`,
      outcome: `<span class="roll-success">Рысь: ${esc(mount.name)} идёт не быстрее полудвижения (≤ SPD) — Трудный Ландшафт игнорируется, тест не нужен.</span>`
    });
  }

  // Вездеход снимает верховой штраф −20; на полном движении и быстрее Рысь не
  // действует — подсказка в диалоге напоминает об этом.
  const allTerrain = "allTerrain" in traits;
  const trot = hasTalent(rider, "Trot", "Рысь");
  // Чувство Скакуна: ранг Survival всадника — бонус тестам Трудного Ландшафта скакуна.
  const senseBonus = mountSenseTerrainBonus(rider);
  const terrainMod = (allTerrain ? 0 : MOUNT_TERRAIN_MOD) + senseBonus;

  new Dialog({
    title: `Трудный Ландшафт верхом — ${mount.name}`,
    content: `
      <form class="wh-vehicle-dialog" style="padding:6px;">
        <div class="atk-dlg-row"><label>${control.label}:</label><input id="mtt-skill" type="number" value="${control.value}"/></div>
        <div class="atk-dlg-row"><label>Верхом:</label><span>${sgn(terrainMod)}${allTerrain ? " — Вездеход" : ""}${senseBonus ? ` — Чувство Скакуна +${senseBonus}` : ""}</span></div>
        <div class="atk-dlg-row"><label>Ландшафт зоны:</label><input id="mtt-zone" type="number" value="0"/></div>
        <div class="atk-dlg-row"><label>Доп. мод:</label><input id="mtt-mod" type="number" value="0"/></div>
        <div class="atk-range-info" style="font-size:0.82em;">
          ${bike ? "Ландшафт не уменьшает SPD байка." : "Всадник выбирает: штраф −20 или половина SPD, как обычно."}
          Провал: 1 непоглощаемого I(Cr) скакуну и тест ${bike ? "Operate−10" : "Survival+0"} — или выпадение из седла.
          ${trot ? "<br>Талант «Рысь» действует только на скорости «без движения»/«полудвижение» (≤ SPD в Ход); на полном движении, Натиске и Беге тест нужен." : ""}
        </div>
        ${testKindHtml({ label: "Трудный Ландшафт верхом" })}
        ${diceModeHtml()}
        <div id="auto-outcome-note" class="roll-dlg-note"></div>
      </form>`,
    buttons: {
      roll: { icon: '<i class="fas fa-dice-d10"></i>', label: "Тест!",
        callback: async html => {
          const val = valOf(html);
          const skill = parseInt(html.find("#mtt-skill").val()) || 0;
          const zone  = parseInt(html.find("#mtt-zone").val()) || 0;
          const extra = parseInt(html.find("#mtt-mod").val()) || 0;
          const tk = readTestKind(val, checkedOf(html), { label: "Трудный Ландшафт верхом" });
          tk.reroll = mergeReroll(null, readDiceChoice(val));
          await resolveMountTerrain(rider, ctx, { skill, zone, extra, terrainMod, tk });
        } },
      cancel: { label: "Отмена" }
    },
    default: "roll",
    render: html => {
      const root = html[0];
      const { updateAutoOutcomeNote } = wireTestKindLive(root, {
        actor: rider, label: "Трудный Ландшафт верхом",
        getBaseEff: () => {
          const skill = parseInt(root.querySelector("#mtt-skill")?.value) || 0;
          const zone  = parseInt(root.querySelector("#mtt-zone")?.value) || 0;
          const extra = parseInt(root.querySelector("#mtt-mod")?.value) || 0;
          return skill + terrainMod + zone + extra;
        }
      });
      root.querySelectorAll("#mtt-skill, #mtt-zone, #mtt-mod").forEach(el => el.addEventListener("input", updateAutoOutcomeNote));
    }
  }, { classes: ["dialog", "wh-attack-dialog"], width: 460 }).render(true);
}

async function resolveMountTerrain(rider, ctx, { skill, zone, extra, terrainMod, tk = { kind: "base", difficulty: 0 } }) {
  const { mount, control } = ctx;
  const total = terrainMod + zone + extra;
  const baseEff = skill + total;
  const { roll, rv, rerollNote, outcome, ruleMods } = await rollWithKind(rider, baseEff, tk, mountTestContext(rider, control.info));
  const { success: passed, deg } = outcome;

  const body = passed
    ? `<div class="roll-outcome"><span class="roll-success">Успех — ${deg} ${_degWord(deg)}. Проехал чисто.</span></div>`
    : `<div class="roll-outcome"><span class="roll-failure">Провал — ${deg} ${_degWord(deg)}.</span></div>
       <div class="roll-damage-section">
         <div class="roll-damage-label">${rollIcon("blood", "#ff6b6b")}Скакуну: <b>1</b> непоглощаемого I(Cr)</div>
         <button class="wh-apply-dmg-btn" type="button"
           data-damage="1" data-penetration="999" data-damage-type="impact" data-damage-subtype="crushing"
           data-hit-location="Торс" data-weapon-name="Трудный ландшафт" data-attacker="${esc(rider.name)}"
           data-felling="0" data-primitive="0" data-ignore-shield="1" data-warp-soak="0">
           Применить 1 урона скакуну — выберите его токен
         </button>
       </div>
       ${saddleButton(rider, "control", testMod(STAY_MOD, mount), "провал Трудного Ландшафта")}`;

  await postCard(rider, {
    icon: rollIcon("burst", "#b0a080"),
    title: `Трудный Ландшафт верхом${outcome.kindLabel ? ` · ${outcome.kindLabel}` : ""} — ${esc(rider.name)}`,
    threshold: rollStatLine({
      label: control.label, base: skill,
      parts: [`${sgn(total)} (верхом ${sgn(terrainMod)}${zone ? `, зона ${sgn(zone)}` : ""}${extra ? `, мод ${sgn(extra)}` : ""})${tk.difficulty ? ` ${sgn(tk.difficulty)} (📊 Сложность)` : ""}`, ...ruleMods.parts],
      threshold: baseEff + (tk.difficulty || 0) + ruleMods.total, rv
    }),
    lines: [outcome.combinedLine, outcome.unnaturalLine],
    rerollNote, critLine: outcome.critLine,
    sections: [body, outcome.extendedLine, outcome.opposedLine]
  }, [roll], outcome);
}

// ── Удержание в седле ─────────────────────────────────────────────────────

/** Виды теста удержания: чем считается порог и как он подписан. */
const SADDLE_KINDS = {
  agility:    { label: "Ловкость (A)",   char: "ag" },
  acrobatics: { label: "Акробатика",     skill: "acrobatics", char: "ag" },
  control:    { label: "Навык управления", control: true }
};

/** Кнопка «удержаться в седле» в карточке — тест идёт от актора всадника. */
function saddleButton(rider, kind, mod, reason) {
  return `
    <div class="roll-defense-section">
      <div class="roll-section-head">Удержаться в седле <span class="roll-head-hint">— ${esc(reason)}</span></div>
      <div class="roll-defense-btns">
        <button class="wh-saddle-btn" type="button" data-actor-uuid="${rider.uuid}"
          data-kind="${kind}" data-mod="${mod ?? 0}" data-reason="${esc(reason)}">
          ${SADDLE_KINDS[kind]?.label || "Тест"} ${sgn(mod ?? 0)}
        </button>
      </div>
    </div>`;
}

/**
 * Тест удержания в седле. Провал — выпадение: урон падения и «лежит».
 * Талант «Опытный Всадник» даёт переброс — карточка предлагает его кнопкой,
 * а не бросает сама: переброс всегда выбор игрока. Это отдельная, книжная
 * возможность («Опытный Всадник»), а не общий Кубик — тест ей не пользуется:
 * маленький DialogV2 перед броском предлагает Вид теста/Сложность/Кубик,
 * как у остальных верховых тестов; булев `reroll` (переброс Опытного Всадника)
 * — параметр самой функции, не путать с объектом Кубика внутри `tk`.
 */
export async function saddleTest(rider, { kind = "agility", mod = 0, reason = "", reroll = false } = {}) {
  const ctx = await mountContext(rider);
  if (!ctx) return;
  const { mount, control, speedKey } = ctx;
  const def = SADDLE_KINDS[kind] || SADDLE_KINDS.agility;

  // Чем бросают — для общего исхода (task-55d0): Навык управления, Акробатика или голая Ловкость (тест Характеристики).
  let base, label, saddleInfo;
  if (def.control) {
    base = control.value;
    label = control.label;
    saddleInfo = control.info;
  } else if (def.skill) {
    saddleInfo = { scope: "skill", key: def.skill, char: def.char };
    const chars = rider.system.characteristics ?? {};
    const rank = rider.system.skills?.[def.skill]?.rank ?? "untrained";
    base = (Number(chars[def.char]?.total) || 0) + (SKILL_RANKS[rank]?.bonus ?? -20);
    label = def.label;
  } else {
    base = Number(rider.system.characteristics?.[def.char]?.total) || 0;
    label = def.label;
    saddleInfo = { char: def.char };
  }

  // «Сращивание» одержимого скакуна: +5×W.b демона именно на эти тесты.
  const splice = spliceBonus(mount);
  const baseEff = base + Number(mod) + splice;

  const tk = await foundry.applications.api.DialogV2.wait({
    window: { title: "Удержаться в седле" },
    classes: ["wh-roll-dialog-window"],
    position: { width: 340 },
    content: `
      <div class="wh-skill-roll-form">
        <div class="roll-dlg-header"><span>Удержаться в седле</span></div>
        <div class="roll-dlg-row"><label>${label}:</label><span>${baseEff}</span></div>
        ${reason ? `<div class="roll-dlg-note">${esc(reason)}</div>` : ""}
        ${testKindHtml({ label: "Удержаться в седле" })}
        ${diceModeHtml()}
        <div id="auto-outcome-note" class="roll-dlg-note"></div>
      </div>`,
    buttons: [
      {
        action: "roll", icon: "fas fa-dice-d10", label: "Тест!", default: true,
        callback: (event, button) => {
          const val = sel => button.form.querySelector(sel)?.value ?? null;
          const checked = sel => !!button.form.querySelector(sel)?.checked;
          const t = readTestKind(val, checked, { label: "Удержаться в седле" });
          t.reroll = mergeReroll(null, readDiceChoice(val));
          return t;
        }
      },
      { action: "cancel", label: "Отмена", callback: () => false }
    ],
    render: (event, dialog) => wireTestKindLive(dialog.element, {
      actor: rider, label: "Удержаться в седле",
      getBaseEff: () => baseEff + (parseInt(dialog.element.querySelector("#test-difficulty")?.value) || 0)
    }),
    rejectClose: false
  });
  if (!tk) return;

  const { roll, rv, rerollNote, outcome, ruleMods } = await rollWithKind(rider, baseEff, tk, mountTestContext(rider, saddleInfo));
  const { success: passed, deg } = outcome;

  const skilled = hasTalent(rider, "Skilled Rider", "Опытный Всадник");
  const rerollBtn = !passed && skilled && !reroll
    ? `<div class="roll-defense-btns"><button class="wh-saddle-reroll-btn" type="button"
         data-actor-uuid="${rider.uuid}" data-kind="${kind}" data-mod="${mod}" data-reason="${esc(reason)}">
         Опытный Всадник — перебросить</button></div>`
    : "";

  const body = passed
    ? `<div class="roll-outcome"><span class="roll-success">Успех — ${deg} ${_degWord(deg)}. Удержался в седле.</span></div>`
    : `<div class="roll-outcome"><span class="roll-failure">Провал — ${deg} ${_degWord(deg)}. Выпадает из седла!</span></div>
       ${rerollBtn}
       ${fallSection(rider, mount, speedKey)}`;

  await postCard(rider, {
    icon: rollIcon("warn", "#ffb84d"),
    title: `Удержаться в седле${outcome.kindLabel ? ` · ${outcome.kindLabel}` : ""} — ${esc(rider.name)}`,
    threshold: rollStatLine({
      label, base,
      parts: [`${sgn(Number(mod) + splice)}${splice ? ` (Сращивание +${splice})` : ""}${tk.difficulty ? ` ${sgn(tk.difficulty)} (📊 Сложность)` : ""}`, ...ruleMods.parts],
      threshold: baseEff + (tk.difficulty || 0) + ruleMods.total, rv
    }),
    lines: [
      outcome.combinedLine, outcome.unnaturalLine,
      reason ? `<div class="roll-threshold" style="font-size:0.82em;color:#5a4a30;">Причина: ${esc(reason)}</div>` : ""
    ],
    rerollNote, critLine: outcome.critLine,
    sections: [body, outcome.extendedLine, outcome.opposedLine]
  }, [roll], outcome);
  return true;
}

/** Блок выпадения: высота, формула урона и кнопка применения к всаднику. */
function fallSection(rider, mount, speedKey) {
  const fall = fallFromSaddle(speedKey, mount);
  const skilled = hasTalent(rider, "Skilled Rider", "Опытный Всадник");
  return `
    <div class="roll-damage-section">
      <div class="roll-damage-label">${rollIcon("blood", "#ff6b6b")}Падение:
        <b>${fall.formula}</b>${fall.height ? ` — как с высоты ${fall.height} м (${MOUNT_SPEEDS[speedKey].label}, SPD ${mountSpd(mount)})` : ""}</div>
      ${fall.note ? `<div class="roll-defense-note">${fall.note}</div>` : ""}
      <button class="wh-saddle-fall-btn" type="button" data-actor-uuid="${rider.uuid}"
        data-formula="${fall.formula}" data-height="${fall.height}">
        Бросить урон падения и лечь
      </button>
      ${skilled ? `<button class="wh-saddle-leap-btn" type="button" data-actor-uuid="${rider.uuid}" data-bike="${isBike(mount) ? 1 : 0}"
        data-formula="${fall.formula}">Опытный Всадник: спрыгнуть на ноги (${isBike(mount) ? "Operate" : "Survival"}(A)+10)</button>` : ""}
    </div>`;
}

/**
 * Опытный Всадник (core стр. 62): Survival(A)+10 для скакуна или Operate(A)+10 для байка — при смерти или
 * сбивании скакуна спрыгнуть на ноги без урона. Провал — обычное падение. Характеристика теста — Ловкость.
 */
export async function skilledRiderLeap(rider, { bike = false, formula = "1d10" } = {}) {
  const ctx = await mountContext(rider);
  const ag = Number(rider.system.characteristics?.ag?.total) || 0;
  // Ранг — у Навыка управления этим скакуном (riderControl): его итог минус его Характеристика.
  const control = ctx?.control;
  const char = control?.info?.char ?? "ag";
  const rankBonus = control ? (Number(control.value) || 0) - (Number(rider.system.characteristics?.[char]?.total) || 0) : -20;
  const mods = autoTestMods(rider, { kind: "skill", key: bike ? "operate" : "survival", char: "ag" });
  const base = ag + rankBonus;
  const threshold = base + 10 + mods.total;
  const roll = await new Roll("1d100").evaluate();
  const out = testOutcome(roll.total, threshold);
  const label = `${bike ? "Operate" : "Survival"}(A)`;
  await postCard(rider, {
    icon: rollIcon("run", "#8fd0ff"), title: `Опытный Всадник — ${esc(rider.name)} спрыгивает`,
    threshold: rollStatLine({ label, base, parts: ["+10", ...(mods.parts ?? [])], threshold, rv: roll.total }),
    sections: [`<div class="roll-outcome"><span class="${out.success ? "roll-success" : "roll-failure"}">${out.success
      ? "Успех — приземляется на ноги без урона." : "Провал — падает."}</span></div>`]
  }, [roll]);
  if (!out.success) await applyFall(rider, formula);
  return out.success;
}

/** Урон падения плюс состояние «лежит»: выпавший из седла оказывается на земле. */
export async function applyFall(rider, formula) {
  const roll = await new Roll(formula || "1d10").evaluate();
  // Стена (Талант Стойкости): сброшенный всадник-носитель вправе пройти S+0 и остаться на ногах
  // (урон падения при этом остаётся). Падение с высоты (movement-actions) не «сбивают» — не подключено.
  const { fields: proneFields, resisted: stayedUp, note: stayNote } = await statusApplyFields(rider, "prone", null,
    { source: "падение из седла" });
  if (Object.keys(proneFields).length) await rider.update(proneFields);
  // Строка броска здесь своя: это не бросок теста (Порога нет), а формула
  // урона падения — «1d10+2: 9», а не «Бросок: 9».
  await postCard(rider, {
    icon: rollIcon("blood", "#ff6b6b"), title: `Выпал из седла — ${esc(rider.name)}`,
    lines: [`<div class="roll-dice">${rollIcon("dice", "#6fe6ff")}${formula}: <b>${roll.total}</b></div>`],
    sections: [fallDamageSectionHtml(roll.total, "Падение из седла"),
      stayedUp ? `<div class="roll-allout-note">${esc(stayNote)}</div>` : `<div class="roll-allout-note">Персонаж лежит на земле.</div>`]
  }, [roll]);
}

/**
 * Скакуна тряхнуло: Критический Эффект, сбит с ног, умер (байк — сломан) или,
 * с Чертой Unruly, просто получил непоглощённый урон. Всадник проходит
 * Acrobatics с поправкой по скорости — иначе вылетает из седла.
 */
export async function showMountDamageTest(rider) {
  const ctx = await mountContext(rider);
  if (!ctx) return;
  const unruly = "unruly" in ctx.traits;
  const mod = acrobaticsStayMod(ctx.speedKey);
  return saddleTest(rider, {
    kind: "acrobatics", mod,
    reason: unruly
      ? "Непослушный скакун — непоглощённый урон"
      : "Скакун получил Крит. Эффект, сбит с ног или погиб"
  });
}

// ── Уклонение верхом (стр. 478) ───────────────────────────────────────────

/**
 * Уклонение верхом устроено по-разному, смотря по кому попадание:
 *  • по скакуну — комбинированный тест с Навыком управления (Survival+0 или
 *    Operate−10): один бросок против наименьшего из двух Пределов (стр. 25);
 *  • по всаднику — обычное Уклонение, но со штрафом −10.
 * Поэтому диалог сначала спрашивает, куда пришлось попадание.
 */
export async function showMountedDodgeDialog(rider, extraMod = 0, hitsCount = 1, attackerUuid = "", attackId = "", evadeCost = 1) {
  const ctx = await mountContext(rider);
  if (!ctx) return null;
  const { mount, control } = ctx;
  const controlMod = testMod(STAY_MOD, mount);

  return new Promise(resolve => {
    new Dialog({
      title: `Уклонение верхом — ${rider.name}`,
      content: `
        <form class="wh-vehicle-dialog" style="padding:6px;">
          <div class="atk-dlg-row"><label>Попадание пришлось:</label>
            <select id="md-target">
              <option value="mount">По скакуну — комбинированное с ${control.label} ${sgn(controlMod)}</option>
              <option value="rider">По всаднику — обычное, но −10</option>
            </select>
          </div>
          <div class="atk-range-info" style="font-size:0.82em;">
            Не-Избирательные атаки бьют по скакуну; попаданием по всаднику считается дубль на броске атаки.
            Атаки по скакуну всадник может и Парировать, как если бы били по нему самому.
          </div>
        </form>`,
      buttons: {
        roll: { icon: '<i class="fas fa-dice-d10"></i>', label: "Уклонение!",
          callback: async html => {
            const target = html.find("#md-target").val();
            await resolveMountedDodge(rider, ctx, target, { extraMod, hitsCount, attackerUuid, attackId, evadeCost });
            resolve(true);
          } },
        cancel: { label: "Отмена", callback: () => resolve(false) }
      },
      default: "roll"
    }, { classes: ["dialog", "wh-attack-dialog"], width: 460 }).render(true);
  });
}

// wdbc-8zi (п.6): объект опций для extraMod/hitsCount/attackerUuid — тот же
// приём и порядок полей, что у _performDodge/_performParry/_performSwerve.
/**
 * Переброс Уклонения верхом с карточки (Разобрать f6bti, combat/defence-reroll.mjs):
 * та же цель попадания (carry.target), без второй Реакции.
 */
export async function rerollMountedDodge(rider, { reroll = null, carry = null, ...opts } = {}) {
  const ctx = await mountContext(rider);
  if (!ctx) return null;
  return resolveMountedDodge(rider, ctx, carry?.target ?? "mount", { ...opts, reroll });
}

async function resolveMountedDodge(rider, ctx, target, { extraMod = 0, hitsCount = 1, attackerUuid = "", attackId = "", evadeCost = 1, reroll = null } = {}) {
  const callOpts = { extraMod, hitsCount, attackerUuid, attackId, evadeCost };
  // Запрет Физических Избеганий после Полной Атаки действует и верхом (rules/full-attack-lock.mjs);
  // В Ногу с Моментом даёт −10 к Уклонению и здесь. Реакция при отказе не тратится.
  const fullAtkLock = avoidanceVerdict(rider, "dodge");
  if (fullAtkLock.blocked) {
    return postTestCard(rider, {
      icon: rollIcon("sword"), title: `Уклонение — ${esc(rider.name)}`, actorUuid: rider.uuid,
      outcome: `<span class="roll-failure">${rollIcon("ban", "#ff6b6b")}${fullAtkLock.reason}</span>`
    });
  }
  extraMod += fullAtkLock.penalty;
  // Уклонение — Реакция (стр. 12) и верхом тоже: та же трата, что в
  // _performDodge, иначе конный всадник уклонялся бы бесплатно без лимита.
  if (!reroll && !(await spendReaction(rider, { forDefense: true, attackId }))) return _noReactionCard(rider, "Уклонение");
  const { mount, control } = ctx;
  const chars = rider.system.characteristics ?? {};
  const rank = rider.system.skills?.dodge?.rank ?? "untrained";
  const dodgeBase = (Number(chars.ag?.total) || 0) + (SKILL_RANKS[rank]?.bonus ?? -20);

  const riderHit = target === "rider";
  const dodgeMod = riderHit ? -10 : 0;
  const dodgeThreshold = dodgeBase + dodgeMod + extraMod;

  // Комбинированный тест (корбук, стр. 25) — ОДИН бросок против наименьшего из
  // двух Пределов, а не два броска с требованием пройти оба (wdbc-orxf: тот
  // прежний вариант ошибочно называл себя «как у любого совместного теста в
  // системе» — второго такого места нет, книжный образец — combat/walker.mjs
  // ::performWalkerDodge). По всаднику попадание — обычное Уклонение, Навык
  // управления сюда не примешивается.
  const ctrlThreshold = riderHit ? null : control.value + testMod(STAY_MOD, mount);
  // Драконий Рыцарь: метка скакуна «+3×Успехи на все Избегания» (rules/dragon-knight.mjs)
  // прибавляется к итоговому порогу — это общий для пары бросок, мимо общих правил.
  // Решение владельца 26.10.2026: бонус идёт ОБОИМ исходам — и при попадании по
  // скакуну, и по всаднику.
  const dragonBonus = dragonKnightEvasionBonus(mount);
  const baseThreshold = ctrlThreshold === null ? dodgeThreshold : combinedThreshold(dodgeThreshold, ctrlThreshold);
  const threshold = baseThreshold + dragonBonus;

  const { roll, rv, passed, deg, critLine } = await rollAgainst(threshold, reroll?.forcedRv);
  const rolls = [roll];
  const lower = ctrlThreshold !== null && ctrlThreshold < dodgeThreshold ? control.label : "Уклонение";

  // Огневая Клеть (Талант Стрелка): каждое снятое попадание стоит cost Успехов — как в _performDodge.
  const cost = Math.max(1, Number(evadeCost) || 1);
  const { total: totalHits, negated, remaining } = negatedHits(passed, Math.floor(deg / cost), hitsCount);
  // Излишек Успехов — банкуется на попадания ДРУГИХ атак того же противника
  // в этом Ходу (стр. 12, module/combat/evasion-pool.mjs). Пеналти — extraMod
  // (мод. приёма атаки), а не внутренний −10 «по всаднику»: тот не от атаки.
  const leftover = passed ? deg - negated * cost : 0;
  const banked = leftover > 0 && await addEvasionSurplus(rider, attackerUuid, leftover, extraMod);

  let outcome;
  if (!passed) {
    outcome = `<span class="roll-failure">Уклонение провалено — ${
      totalHits > 1 ? `все ${totalHits} ${_hitWord(totalHits)} проходят.` : "попадание проходит."}</span>`;
  } else if (remaining === 0) {
    outcome = `<span class="roll-success">Уклонение успешно — ${deg} ${_degWord(deg)}${
      totalHits > 1 ? `, снимает все ${totalHits} ${_hitWord(totalHits)}` : ""}!</span>`;
  } else {
    outcome = `<span class="roll-failure">${rollIcon("warn", "#ffb84d")}Уклонение успешно — ${deg} ${_degWord(deg)}, снимает ${negated} из ${totalHits} ${_hitWord(totalHits)}. ${remaining} ${_hitWord(remaining)} всё ещё проходит.</span>`;
  }
  const leftoverNote = banked
    ? `<div class="roll-defense-note">Остаётся ${leftover} ${_leftoverSuccessPhrase(leftover)} — можно потратить на попадания других атак этого противника в этом Ходу (2 Усп./попадание).</div>`
    : "";

  const attackerDoc = attackerUuid ? await fromUuid(attackerUuid).catch(() => null) : null;
  await postCard(rider, {
    icon: rollIcon("run"), title: `Уклонение верхом — ${esc(rider.name)}`,
    threshold: `<div class="roll-threshold">Цель попадания: <b>${riderHit ? "всадник" : esc(mount.name)}</b></div>`,
    lines: [
      rollStatLine({
        base: `Уклонение ${dodgeBase} ${sgn(dodgeMod + extraMod)} = ${dodgeThreshold}${
          ctrlThreshold !== null ? `, ${control.label} ${control.value} ${sgn(testMod(STAY_MOD, mount))} = ${ctrlThreshold} — Комбинированный (ниже оказался ${lower})` : ""
        }${dragonBonus ? `; 🐉 Драконий Рыцарь +${dragonBonus} (метка скакуна на Избегания)` : ""}`,
        threshold, rv
      })
    ],
    critLine, outcome,
    sections: [leftoverNote, reroll ? `<div class="roll-defense-note">Переброс: ${esc(reroll.label || "")}</div>` : "",
      defenceRerollSectionHtml(defenceRerollsFor(rider, "mountDodge", {
        attackerActor: attackerDoc?.actor ?? attackerDoc, isMelee: true, passed, rerolled: !!reroll }), "mountDodge")]
  }, rolls, null, defenceTestFlagsFor(rider, "mountDodge", callOpts, { target }, { passed, rerolled: !!reroll }));
}

// ── Куда пришлось попадание ───────────────────────────────────────────────

/**
 * Разбор не-Избирательного попадания по паре: обычно бьёт скакуна, дубль —
 * всадника, а Черта Stand делит по чётности. Бросок атаки вводится вручную:
 * карточка атаки не знает, верхом ли цель, — цель выбирается уже после броска.
 */
/**
 * Считает, куда пришлось попадание (по броску атаки), и постит карточку —
 * общая логика для ручного диалога и кнопки «Определить» прямо в карточке
 * атаки (wdbc-7as8, бросок уже известен — передаётся, не перепечатывается).
 *
 * `unseen` (wdbc-1rno.2) — приходит от кнопки в карточке (data-unseen,
 * attack-card.mjs), знающей была ли ЭТА атака Незримой; у ручного диалога
 * (мод.mjs:884, роль вводится руками) такого контекста нет — по умолчанию
 * false, тот же честный предел, что у остальных источников Незримого без
 * прямой карточки-источника.
 */
export async function resolveHitAllocation(rider, rv, { unseen = false, attack = "" } = {}) {
  const ctx = await mountContext(rider);
  if (!ctx) return;
  const { mount, traits } = ctx;
  rv = parseInt(rv) || 0;
  const target = hitTarget(rv, mount, { traits, rider, unseen });
  const toRider = target === "rider";
  // «Бросок атаки» — чужой бросок, разбираемый этой карточкой, а не свой:
  // строка своя, а не общая «Бросок».
  await postCard(rider, {
    icon: rollIcon("target", "#8fd0ff"), title: `Попадание верхом — ${esc(rider.name)}`,
    lines: [`<div class="roll-dice">Бросок атаки: <b>${rv}</b></div>`],
    outcome: `<span class="${toRider ? "roll-failure" : "roll-success"}">
      Попадание по ${toRider ? "ВСАДНИКУ" : `скакуну — ${esc(mount.name)}`}.</span>`,
    sections: [
      `<div class="roll-defense-note">Уклонение: ${toRider
        ? "обычное, со штрафом −10."
        : `комбинированное с ${ctx.control.label} ${sgn(testMod(STAY_MOD, mount))}; можно и Парировать.`}</div>`,
      `<div class="roll-defense-note">Избирательные атаки: по всаднику
      <b>${sgn(mountSelectiveMod("rider", mount))}</b>${
        mountSelectiveMod("rider", mount) === SELECTIVE_MODS.riderCovered ? " (Укрытие)" : ""
      }, по скакуну <b>${sgn(mountSelectiveMod("mount", mount))}</b>.</div>`,
      // Железный Скакун: попадание по всаднику можно перенести на скакуна — только от
      // засекаемых атак (Незримая кнопки не получает).
      toRider && !unseen && hasTalent(rider, "Iron Mount", "Железный Скакун")
        ? `<div class="roll-defense-btns"><button class="wh-iron-mount-btn" type="button" data-actor-uuid="${rider.uuid}" data-attack="${esc(attack)}"
             title="Operate−10 или Survival−10: перенести попадание(я) этой атаки на скакуна; на 3+ Успеха скакуну +AP (Успехи−2). ½P.b раз в Раунд.">
             Железный Скакун — перенести на скакуна (${esc(ctx.control.label)}−10)</button></div>`
        : ""
    ]
  });
}

/**
 * Iron Mount / Железный Скакун (Талант Всадника, Sahara 3-cross-actor-5482):
 * получив попадание верхом (после Избеганий), всадник проходит Operate−10 или
 * Survival−10 — тем Навыком управления, что у этой пары (riderControl), — чтобы
 * перенести попадание(я) ОДНОЙ атаки на скакуна/байк. На 3+ Успеха скакун получает
 * ещё +AP (Успехи−2) от этой атаки. Не более ½P.b раз в Раунд (в бою; метка на
 * всаднике держит боевой Раунд); «только от засекаемых атак» — кнопки нет у
 * Незримых (resolveHitAllocation).
 *
 * Сам урон система не переносит: сумма попадания лежит на кнопке «Применить урон»
 * карточки атаки, а не здесь, поэтому карточка называет, на кого его применить и
 * сколько AP прибавить скакуну.
 */
export const IRON_MOUNT_REDIRECT_FLAG = "ironMountRedirect";

export async function ironMountTest(rider, { attack = "" } = {}) {
  if (!hasTalent(rider, "Iron Mount", "Железный Скакун")) {
    return ui.notifications.warn("⚠️ Перенос попадания на скакуна — Талант «Железный Скакун».");
  }
  const ctx = await mountContext(rider);
  if (!ctx) return;
  const { mount, control } = ctx;

  // «Раз в Раунд»: метка хранит боевой Раунд и сколько попыток в нём потрачено.
  const combat = game.combat?.started ? game.combat : null;
  const limit = ironMountLimit(rider);
  const mark = rider.getFlag?.("warhammer-dbc", "ironMount");
  const used = (combat && mark && mark.combatId === combat.id && mark.round === combat.round) ? mark.used : 0;
  if (combat && used >= limit) {
    return ui.notifications.warn(`Железный Скакун: не более ½P.b (${limit}) раз в Раунд — лимит этого Раунда исчерпан.`);
  }
  if (combat) await rider.setFlag("warhammer-dbc", "ironMount", { combatId: combat.id, round: combat.round, used: used + 1 });

  const baseEff = control.value - 10;
  const { roll, rv, rerollNote, outcome, ruleMods } = await rollWithKind(rider, baseEff, { kind: "base", difficulty: 0 },
    mountTestContext(rider, control.info));
  const { success: passed, deg } = outcome;
  const ap = passed ? ironMountArmor(deg) : 0;
  // Перенос делает система (core-12 п.10): метка на всаднике — урон этой атаки,
  // применённый к всаднику, уходит скакуну (combat/damage.mjs::applyDamageToActor).
  // Только в бою (вне боя Раунда нет — метка жила бы вечно) и с ключом этой атаки, если он известен
  // (кнопка «Верхом» карточки атаки): иначе первую подошедшую атаку закрепляет перенос.
  if (passed && combat) await rider.setFlag("warhammer-dbc", IRON_MOUNT_REDIRECT_FLAG, {
    mountUuid: mount.uuid, ap, combatId: combat.id, round: combat.round, attack });
  const body = passed
    ? `<div class="roll-outcome"><span class="roll-success">Успех — ${deg} ${_degWord(deg)}. Попадание(я) этой атаки перенесено на скакуна — ${esc(mount.name)}${combat
         ? ": урон, применённый к всаднику, уйдёт скакуну сам."
         // Вне боя Раунда нет — метку не на что ограничить (QA task-12, 08.12): урон применяют скакуну руками.
         : ". Вне боя система урон не переносит — примените его к скакуну (выделите его токен)."}</span></div>
       ${ap ? `<div class="roll-defense-note">3+ Успеха: скакуну ещё <b>+${ap} AP</b> от этой атаки (Успехи−2)${combat ? " — прибавится само" : " — учтите при применении урона"}.</div>` : ""}`
    : `<div class="roll-outcome"><span class="roll-failure">Провал — ${deg} ${_degWord(deg)}. Попадание остаётся на всаднике.</span></div>`;

  await postCard(rider, {
    icon: rollIcon("shield", "#8fd0ff"),
    title: `Железный Скакун — ${esc(rider.name)}`,
    threshold: rollStatLine({ label: control.label, base: control.value, parts: ["−10", ...ruleMods.parts], threshold: baseEff + ruleMods.total, rv }),
    lines: [outcome.combinedLine, outcome.unnaturalLine],
    rerollNote, critLine: outcome.critLine,
    sections: [body]
  }, [roll], outcome);
}

/**
 * Dragon Knight / Драконий Рыцарь (Талант Всадника, Sahara 3-cross-actor-5482):
 * «Если персонаж и скакун действуют в одну Инициативу, за полудействие он может
 * пройти Survival−10, чтобы дать скакуну +3×Успехи на все Атаки или Избегания до
 * начала их следующего Хода (выбирая до броска)». «В одну Инициативу» — пара «в
 * ритм скакуна», Чувство Скакуна или одержимый скакун (rules/mount.mjs::
 * pairInitiative). Метка ложится на скакуна (rules/dragon-knight.mjs), её читает
 * сбор ситуативных правил; снимает начало следующего Хода всадника.
 * @returns {Promise<boolean>} true — бонус выдан
 */
export async function dragonKnightTest(rider) {
  if (!hasTalent(rider, "Dragon Knight", "Драконий Рыцарь")) {
    ui.notifications.warn("⚠️ Бонус скакуну — Талант «Драконий Рыцарь».");
    return false;
  }
  const mount = await mountOf(rider);
  if (!mount) {
    ui.notifications.warn("⚠️ Персонаж не верхом: скакун не выбран на панели «ВЕРХОМ».");
    return false;
  }
  const sameInitiative = !!rider.system?.mount?.sync
    || hasTalent(rider, "Mount Sense", "Чувство Скакуна") || isPossessed(mount);
  if (!sameInitiative) {
    ui.notifications.warn("Драконий Рыцарь: всадник и скакун должны действовать в одну Инициативу — включите «в ритм скакуна» на панели ВЕРХОМ или возьмите Чувство Скакуна.");
    return false;
  }

  // Нет ОД на полудействие — не спрашиваем «что усилить» зря.
  if (!canSpendActionPoints(rider, 1)) {
    ui.notifications.warn(`Драконий Рыцарь: не хватает ОД на полудействие (${rider.name}).`);
    return false;
  }

  const mode = await foundry.applications.api.DialogV2.wait({
    window: { title: `Драконий Рыцарь — ${rider.name}` },
    content: `<p>Бонус <b>+3×Успехи</b> (тест Выживания−10) достанется скакуну «${esc(mount.name)}» на ВСЕ Атаки или ВСЕ Избегания до начала следующего Хода. Выбирайте до броска.</p>`,
    buttons: [
      { action: "attack", label: "Атаки скакуна", default: true, callback: () => "attack" },
      { action: "evasion", label: "Избегания скакуна", callback: () => "evasion" },
      { action: "cancel", label: "Отмена", callback: () => null }
    ],
    rejectClose: false
  });
  if (!mode) return false;

  // Полудействие: голосом/жестом книга не уточняет — обычное, не ментальное (Ярость его не запрещает).
  if (!(await spendActionPoints(rider, 1))) return false;

  const survival = Number(rider.system?.skills?.survival?.total);
  const base = Number.isFinite(survival) ? survival : -20;
  const baseEff = base - 10;
  const { roll, rv, rerollNote, outcome, ruleMods } = await rollWithKind(rider, baseEff, { kind: "base", difficulty: 0 },
    mountTestContext(rider, { scope: "skill", key: "survival", char: "ag" }));
  const { success: passed, deg } = outcome;
  const value = passed ? dragonKnightValue(deg) : 0;

  let applied = false;
  if (value > 0) {
    try {
      await mount.setFlag("warhammer-dbc", DRAGON_KNIGHT_FLAG,
        { mode, value, riderUuid: rider.uuid, combatId: game.combat?.id ?? "", round: game.combat?.round ?? 0 });
      applied = true;
    } catch (e) { console.warn("warhammer-dbc | Драконий Рыцарь: метка на скакуне", e); }
  }
  const what = mode === "attack" ? "все Атаки" : "все Избегания";
  const body = !passed
    ? `<div class="roll-outcome"><span class="roll-failure">Провал — ${deg} ${_degWord(deg)}. Скакун бонуса не получает.</span></div>`
    : applied
      ? `<div class="roll-outcome"><span class="roll-success">Успех — ${deg} ${_degWord(deg)}. ${esc(mount.name)} получает <b>+${value}</b> на ${what} до начала следующего Хода всадника — подставляется в тесты скакуна само.</span></div>`
      : `<div class="roll-outcome"><span class="roll-success">Успех — ${deg} ${_degWord(deg)}: <b>+${value}</b> скакуну на ${what}.</span></div>
         <div class="roll-defense-note">Метку на скакуне поставить не удалось (нет прав на его токен) — впишите бонус вручную.</div>`;
  await postCard(rider, {
    icon: rollIcon("shield", "#ffb84d"),
    title: `Драконий Рыцарь — ${esc(rider.name)}`,
    threshold: rollStatLine({ label: "Выживание", base, parts: ["−10", ...ruleMods.parts], threshold: baseEff + ruleMods.total, rv }),
    lines: [outcome.combinedLine, outcome.unnaturalLine],
    rerollNote, critLine: outcome.critLine,
    sections: [body]
  }, [roll], outcome);
  return applied;
}

/** Начало Хода всадника: бонус Драконьего Рыцаря на скакуне гаснет («до начала следующего Хода»). */
export async function clearDragonKnight(rider) {
  const uuid = rider?.system?.mount?.uuid;
  if (!uuid) return;
  const mount = await fromUuid(uuid).catch(() => null);
  if (mount?.getFlag?.("warhammer-dbc", DRAGON_KNIGHT_FLAG)) {
    await mount.unsetFlag("warhammer-dbc", DRAGON_KNIGHT_FLAG).catch(() => {});
  }
}

/** Ручной диалог (fallback без карточки под рукой) — тот же расчёт, что и кнопка. */
export async function showHitAllocationDialog(rider, defaultRv = 0) {
  const ctx = await mountContext(rider);
  if (!ctx) return;
  const stand = "stand" in ctx.traits;

  new Dialog({
    title: `Попадание верхом — ${rider.name}`,
    content: `
      <form class="wh-vehicle-dialog" style="padding:6px;">
        <div class="atk-dlg-row"><label>Бросок атаки:</label><input id="ha-roll" type="number" value="${parseInt(defaultRv) || 0}" min="1" max="100"/></div>
        <div class="atk-range-info" style="font-size:0.82em;">
          ${stand
            ? "Стойка: чётный результат — по всаднику, нечётный — по скакуну."
            : "Дубль (11, 22 … 99) — по всаднику, любой другой результат — по скакуну."}
        </div>
      </form>`,
    buttons: {
      ok: { icon: '<i class="fas fa-crosshairs"></i>', label: "Определить",
        callback: html => resolveHitAllocation(rider, html.find("#ha-roll").val()) },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }, { classes: ["dialog", "wh-attack-dialog"], width: 440 }).render(true);
}

// ── Ремонт байка (стр. 478) ───────────────────────────────────────────────

/**
 * Ремонт байка идёт не как у большой техники (та чинится по своей таблице
 * условий и темпа, combat/vehicle.mjs): у байка это смена работы и один тест
 * Tech-Use — −20 повреждённому, −40 сломанному, по 1 Структуры за Успех.
 * Провал ремонта СЛОМАННОГО байка означает, что остов годится только на лом.
 */
export async function showBikeRepairDialog(bikeActor) {
  if (!isBike(bikeActor)) return ui.notifications.warn("⚠️ Это не байк.");
  const s = bikeActor.system.structure ?? {};
  const broken = (Number(s.value) || 0) <= 0 && (Number(s.critical) || 0) > 0;
  const mode = broken ? BIKE_REPAIR.broken : BIKE_REPAIR.damaged;

  new Dialog({
    title: `Ремонт байка — ${bikeActor.name}`,
    content: `
      <form class="wh-vehicle-dialog" style="padding:6px;">
        <div class="atk-dlg-header"><span class="atk-weapon-name">${esc(bikeActor.name)}</span>
          <span style="opacity:.7">${broken ? "— сломан" : `— Структура ${s.value ?? 0}/${s.max ?? 0}`}</span></div>
        <div class="atk-dlg-row"><label>Tech-Use (итог):</label><input id="br-skill" type="number" value="30"/></div>
        <div class="atk-dlg-row"><label>Ремонт:</label><span>${sgn(mode.mod)} — ${mode.label}</span></div>
        <div class="atk-dlg-row"><label>Подходящие детали:</label>
          <select id="br-parts"><option value="0">Нет</option><option value="${BIKE_REPAIR.partsBonus}">Есть (+${BIKE_REPAIR.partsBonus})</option></select></div>
        <div class="atk-dlg-row"><label>Инструменты и пр.:</label><input id="br-mod" type="number" value="0"/></div>
        <div class="atk-range-info" style="font-size:0.82em;">
          Требуется смена работы. Каждый Успех — +${mode.perSuccess} Структуры.
          ${broken ? "<b>Провал: остов годится только на лом — новый байк сделать легче, чем починить этот.</b>" : ""}
        </div>
        ${testKindHtml({ label: "Ремонт байка" })}
        ${diceModeHtml()}
        <div id="auto-outcome-note" class="roll-dlg-note"></div>
      </form>`,
    buttons: {
      roll: { icon: '<i class="fas fa-wrench"></i>', label: "Ремонт!",
        callback: async html => {
          const val = valOf(html);
          const skill = parseInt(html.find("#br-skill").val()) || 0;
          const parts = parseInt(html.find("#br-parts").val()) || 0;
          const extra = parseInt(html.find("#br-mod").val()) || 0;
          const tk = readTestKind(val, checkedOf(html), { label: "Ремонт байка" });
          tk.reroll = mergeReroll(null, readDiceChoice(val));
          await resolveBikeRepair(bikeActor, { skill, parts, extra, mode, broken, tk });
        } },
      cancel: { label: "Отмена" }
    },
    default: "roll",
    render: html => {
      const root = html[0];
      const { updateAutoOutcomeNote } = wireTestKindLive(root, {
        actor: bikeActor, label: "Ремонт байка",
        getBaseEff: () => {
          const skill = parseInt(root.querySelector("#br-skill")?.value) || 0;
          const parts = parseInt(root.querySelector("#br-parts")?.value) || 0;
          const extra = parseInt(root.querySelector("#br-mod")?.value) || 0;
          return skill + mode.mod + parts + extra;
        }
      });
      root.querySelectorAll("#br-skill, #br-parts, #br-mod").forEach(el => el.addEventListener("input", updateAutoOutcomeNote));
    }
  }, { classes: ["dialog", "wh-attack-dialog"], width: 460 }).render(true);
}

async function resolveBikeRepair(bikeActor, { skill, parts, extra, mode, broken, tk = { kind: "base", difficulty: 0 } }) {
  const total = mode.mod + parts + extra;
  const baseEff = skill + total;
  const { roll, rv, rerollNote, outcome, ruleMods } = await rollWithKind(bikeActor, baseEff, tk, mountTestContext(bikeActor, { scope: "skill", key: "techUse", char: "int" }));
  const { success: passed, deg } = outcome;

  const s = bikeActor.system.structure ?? {};
  const max = Number(s.max) || 0;
  let body;

  if (passed) {
    const gain = deg * mode.perSuccess;
    let crit = Number(s.critical) || 0;
    let val  = Number(s.value) || 0;
    let left = gain;
    if (crit > 0) { const take = Math.min(crit, left); crit -= take; left -= take; }
    if (left > 0) val = Math.min(max, val + left);
    await bikeActor.update({ "system.structure.value": val, "system.structure.critical": crit });
    body = `<div class="roll-outcome"><span class="roll-success">Успех — ${deg} ${_degWord(deg)}. Восстановлено <b>+${gain}</b> Структуры.</span></div>
      <div class="roll-damage-meta">Структура: <b>${s.value ?? 0}${s.critical ? `/крит ${s.critical}` : ""}</b> → <b>${val}${crit ? `/крит ${crit}` : ""}</b>${max ? ` (макс. ${max})` : ""}</div>`;
  } else {
    body = `<div class="roll-outcome"><span class="roll-failure">Провал — ${deg} ${_degWord(deg)}.</span></div>
      ${broken && mode.failScraps
        ? `<div class="roll-allout-note">Остов байка годится только на лом — сделать новый легче, чем починить этот.</div>`
        : `<div class="roll-allout-note">Структура не восстановлена. Попытку можно повторить, потратив ещё смену работы.</div>`}`;
  }

  await postCard(bikeActor, {
    icon: rollIcon("wrench", "#c9b08a"),
    title: `Ремонт байка${outcome.kindLabel ? ` · ${outcome.kindLabel}` : ""} — ${esc(bikeActor.name)}`,
    threshold: rollStatLine({
      label: "Tech-Use", base: skill,
      parts: [`${sgn(total)} (ремонт ${sgn(mode.mod)}${parts ? `, детали +${parts}` : ""}${extra ? `, мод ${sgn(extra)}` : ""})${tk.difficulty ? ` ${sgn(tk.difficulty)} (📊 Сложность)` : ""}`, ...ruleMods.parts],
      threshold: baseEff + (tk.difficulty || 0) + ruleMods.total, rv
    }),
    lines: [outcome.combinedLine, outcome.unnaturalLine],
    rerollNote, critLine: outcome.critLine,
    sections: [body, outcome.extendedLine, outcome.opposedLine]
  }, [roll], outcome);
}
