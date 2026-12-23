// module/sheets/attack/form.mjs
// ══════════════════════════════════════════════════════════════════════════
//  ЧТЕНИЕ ФОРМЫ ОКНА АТАКИ и два имени возможностей, которые нужны и расчёту,
//  и подключению окна (wdbc-uh56).
//
//  Отдельным файлом ради развязки: sheets/attack-dialog.mjs собирает диалог, а
//  sheets/attack/dialog.mjs его подключает, и обоим нужно одно и то же. Пока
//  это лежало в attack-dialog.mjs, получался круг импортов — ровно тот, что
//  сегодня уже подвешивал загрузку модулей насмерть (wdbc-795h, см. AGENTS.md).
//  Здесь файл-лист: он не импортирует ни один из этих двух.
// ══════════════════════════════════════════════════════════════════════════

import { mergeReroll } from "../../rules/test-kind-widget.mjs";
import { SEEKER_SIZE_RULES } from "../../rules/runic-shot.mjs";
import { BROTHERHOOD_ARM_RULE } from "../../rules/brotherhood-arms.mjs";


/** Возможность «раз в Раунд авто-попадание рукопашной» (Локус Неизбежности). */
export const AUTO_HIT_CAPABILITY = "autoHit.melee.oncePerRound";
/** Возможность «Полная атака как база приёма». */
export const FULL_ATTACK_CAPABILITY = "technique.baseFullAttack";
/**
 * Всё, что игрок отметил в окне, — одним чтением формы.
 *
 * Читатель намеренно ровно один. Раньше пересчёт в открытом окне и сам бросок
 * складывали модификаторы порознь, и расхождение между ними означало бы, что
 * игрок видит одно число, а кидается другое. Теперь это верно по построению.
 *
 * @param {HTMLFormElement} form       форма окна (DialogV2 отдаёт её в button.form)
 * @param {object[]}        ammoConds  условные эффекты боеприпаса, стр. 203
 */
export function readAttackForm(form, ammoConds) {
  const el   = sel => form.querySelector(sel);
  const all  = sel => [...form.querySelectorAll(sel)];
  // .selected — у варианта списка: «В упор» теперь строка списка «Дистанция».
  const on   = sel => { const e = el(sel); return !!(e?.checked || e?.selected); };
  const attr = (sel, key) => parseInt(el(sel)?.dataset?.[key]) || 0;

  const ROF = "#atk-rof option:checked";

  // Стойка/База/Приём/Хват/Профиль — undefined, если в форме нет такого
  // списка (стрелковое: только Хват и Профиль), resolveSelection тогда берёт
  // стартовое значение диалога.
  const stanceKey    = el("#atk-stance option:checked")?.value;
  const baseKey      = el("#atk-base option:checked")?.value;
  const maneuverKey  = el("#atk-maneuver option:checked")?.value;
  const gripKeySel   = el("#atk-grip option:checked")?.value;
  const profIdxRaw   = el("#atk-profile option:checked")?.value;
  const profIdxSel   = profIdxRaw === undefined ? undefined : Number(profIdxRaw);
  // Длина Оружия, правило 5 (wdbc-x1nz.2.67.2) — список «Длина» есть только у
  // оружия с диапазоном Rng; undefined, если его в форме нет вовсе — resolveSelection тогда берёт верхнюю
  // границу range, как раньше.
  const lengthRaw    = el("#atk-length option:checked")?.value;
  const lengthSel    = lengthRaw === undefined ? undefined : Number(lengthRaw);

  const ammoSel = all(".atk-ammo-cond:checked")
    .map(cb => ammoConds[parseInt(cb.dataset.idx)]).filter(Boolean);

  // Галочки от реестра правил — тот же формат, что у Особенностей Происхождения
  // и предметных rollMods в диалоге броска навыка.
  let ruleMods = 0, halvePenalty = false;
  const ruleParts = [];
  for (const cb of all(".rule-mod:checked")) {
    const value = parseInt(cb.dataset.value) || 0;
    ruleMods += value;
    ruleParts.push({ label: cb.dataset.name, value });
    if (cb.dataset.halve === "1") halvePenalty = true;
  }

  const allOut = on("#atk-allout");

  // Галочки Талантов главы 3 (sheets/attack/talent-toggles.mjs): ключ → bool | значение select.
  const talentToggles = Object.fromEntries(all(".atk-talent-toggle").map(e =>
    [e.dataset.key, e.type === "checkbox" ? !!e.checked : (e.value || "")]));
  // Рунная Артиллерия (Питати): одиночный выстрел рунной пулей — строки дальности не в Порог.
  const runicArtilleryWaived = !!talentToggles.runicShot && el(ROF)?.value === "single";
  // Ситуативные в порог, поимённо: у автоуспеха data-value уже 0, автопровал решает бросок сам.
  const sitCounted = all(".atk-mod-cb:not([data-autofail]):checked")
    .filter(cb => !(runicArtilleryWaived && cb.dataset.runicArtillery === "1"));
  // Пуля Искатель (rules/runic-shot.mjs::seekerThresholdOffset): что из отмеченного она гасит.
  const sumChecked = sel => all(sel).reduce((n, cb) => n + (parseInt(cb.dataset.value) || 0), 0);
  const seekerMelee = sumChecked(".atk-mod-cb[data-seeker='melee']:checked");
  const seekerLos   = sumChecked(".atk-mod-cb[data-seeker='los']:checked");
  const sizePenalty = Math.min(0, all(".rule-mod:checked")
    .filter(cb => SEEKER_SIZE_RULES.includes(cb.dataset.ruleId))
    .reduce((n, cb) => n + (parseInt(cb.dataset.value) || 0), 0));

  // Выбранный переброс: −1 значит «без переброса». Именной (от правила)
  // важнее общего Кубика (Преимущество/Помеха) — тот же приём, что у диалога
  // Навыка/Характеристики (rules/test-kind-widget.mjs).
  const rerollEl = el(".rule-reroll-opt:checked");
  const rerollIdx = parseInt(rerollEl?.dataset?.idx ?? "-1");
  const namedReroll = rerollIdx >= 0
    // Подпись нужна дублям Ветерана (rules/veteran-doubles.mjs) — без неё
    // Лорд Жнец/Убийца Чемпионов не узнавали свой бросок (QA 04.12).
    ? { mode: rerollEl.dataset.mode, rolls: parseInt(rerollEl.dataset.rolls) || 2,
        label: (rerollEl.text ?? rerollEl.parentElement?.textContent)?.trim() || "Переброс" }
    : null;
  const diceChoice = el(".dice-mode-opt:checked")?.value ?? "normal";

  return {
    reroll: mergeReroll(namedReroll, diceChoice),
    autoFail:   all(".atk-mod-cb[data-autofail]:checked").length > 0,
    // Причина автопровала — подпись отмеченной галочки без «(провал)» и пометок.
    autoFailLabel: all(".atk-mod-cb[data-autofail]:checked")
      .map(cb => (cb.dataset?.name ?? cb.parentElement?.querySelector("span")?.textContent ?? "").replace(/\s*\(провал\).*$/, "").replace(/^[^\p{L}\p{N}]+/u, "").trim())
      .filter(Boolean).join(", "),
    // Беспомощная цель в упор/в рукопашной (см. specificMods выше) — авто-
    // успех и удвоенный урон вместо обычного порога, отдельно от autoFail.
    autoSuccess: all(".atk-mod-cb[data-autosuccess]:checked").length > 0,
    char:       el("#atk-char")?.value,
    modifier:   parseInt(el("#atk-modifier")?.value) || 0,
    // Обе руки одним действием (wdbc-3jlm). Само число штрафа форма не
    // считает — она только сообщает выбор; штраф собирает rules/dual-wield.mjs
    // по Талантам и паре оружия, а вписывает его в порог attack-dialog.mjs.
    dualWield:  !!el("#atk-off-hand")?.value,
    offHandId:  el("#atk-off-hand")?.value || "",
    // Режим огня второй руки (wdbc-pb60, «Огонь из Всех Орудий»): свой
    // независимый контрол, по умолчанию «Одиночный» — то же поведение, что
    // было жёстко зашито раньше, просто теперь явное и переключаемое.
    offRofMode: el("#atk-off-rof")?.value || "single",
    // Полный Огонь (rules/full-fire.mjs): второй ствол пары и его режим огня.
    fullFire:     !!el("#atk-full-fire-with")?.value,
    fullFireWith: el("#atk-full-fire-with")?.value || "",
    fullFireRof:  el("#atk-full-fire-rof")?.value || "single",
    // Мехадендриты в бою (rules/mechadendrites.mjs): "" | "focus" | "reaction".
    dendriteMode: el("#atk-dendrite-mode")?.value || "",
    dmgBonus:   parseInt(el("#atk-dmg-bonus")?.value) || 0,
    // Дар «Братство»: удар рукой демона — урон с S.b демона (rules/brotherhood-arms.mjs).
    brotherhoodArm: all(".rule-mod:checked").some(cb => cb.dataset.ruleId === BROTHERHOOD_ARM_RULE),
    coverMod:   parseInt(el("#atk-cover")?.value) || 0,
    // Штраф стрельбы с седла (wdbc-8nz6) — раньше нигде не применялся к
    // настоящему броску, только показывался в панели «ВЕРХОМ». Авто-число
    // предполагает обычное личное оружие; для Интегрированного/турели
    // Коляски (штраф ниже/отсутствует) поле правится руками.
    mountRangedMod: parseInt(el("#atk-mount-ranged")?.value) || 0,
    // Стрельба на Подавление (стр. 34): RoF выбирает стрелок — полуавтомат
    // (цели Подавление −10) или автомат (−20). Вариант полуавтомата —
    // «suppressionSemi», дальше по конвейеру это обычный режим "suppression"
    // с suppressionRof: "semi".
    rofMode:    el(ROF)?.value === "suppressionSemi" ? "suppression" : el(ROF)?.value,
    suppressionRof: el(ROF)?.value === "suppressionSemi" ? "semi"
      : el(ROF)?.value === "suppression" ? "full" : "",
    rofKey:     el(ROF)?.value,
    rofBonus:   attr(ROF, "bonus"),
    // Fanning / Быстрый Курок (wdbc-fy33): RoF Длинной очереди 2..BS.b по
    // выбору — 0 значит «поля в форме нет» (Талант неактивен для этого броска).
    fanningRof: parseInt(el("#atk-fanning-rof")?.value) || 0,
    // Широкая Очередь (стр. 35, wdbc-x1nz.2.53) — галочка сама решает только
    // «хочет ли игрок», настоящую проверку (Очередь ли выбрана, хватает ли ей
    // RoF 3) делает attack.mjs по rofMode/sys, не форма.
    wideBurst:  el("#atk-wide-burst")?.checked || false,
    // Двойной Выстрел (Талант Стрелка): галочка видна только носителю Таланта.
    doubleTap:  el("#atk-double-tap")?.checked || false,
    // По Этим Координатам (Талант Стрелка): запрет Избирательной и Прицеливания.
    onThisMark: el("#atk-on-this-mark")?.checked || false,
    talentToggles,
    runicArtilleryWaived,
    // Одиночный выстрел рунной пулей (Рунная Артиллерия, Пуля Искатель).
    runicSingle: runicArtilleryWaived,
    seekerMelee, seekerLos, sizePenalty,
    // Тесное помещение (стр. 36, wdbc-x1nz.2.63) — ГМ решает на глаз, галочка
    // видна только у Взрывного (attack-dialog.mjs::confinedSpaceHtml).
    confinedSpace: el("#atk-confined-space")?.checked || false,
    // Молот/Топор по цели у стены (core.json, «Типы Рукопашного Оружия») —
    // ГМ решает на глаз, галочка видна только этим двум типам
    // (attack-dialog.mjs::targetAgainstWallHtml); «лежащая» цель определяется
    // автоматически, эта галочка нужна только для «прижата к стене».
    targetAgainstWall: el("#atk-target-against-wall")?.checked || false,
    braceCharge: el("#atk-brace-charge")?.checked || false,
    // Рапира, Выпад (core.json, «Типы Рукопашного Оружия») — галочка видна
    // только этому подтипу (attack-dialog.mjs::rapierIgnoreRngHtml); эффект
    // (−10 к штрафу Избирательной атаки) считается в thresholdParts живьём
    // по f.maneuverKey/f.aimVal, здесь только читается сырой чекбокс.
    rapierIgnoreRng: el("#atk-rapier-ignore-rng")?.checked || false,
    // Обход щита цели (стр. 240, attack-dialog.mjs::shieldBypassHtml): "dome" | "penetrating" | "".
    shieldBypass: el("#atk-bypass-dome")?.checked ? "dome" : (el("#atk-bypass-pen")?.checked ? "penetrating" : ""),
    // Сабля, Верховая Атака (core.json, «Типы Рукопашного Оружия») — галочка
    // видна только этому подтипу и только верхом (attack-dialog.mjs::
    // sabreSecondAttackHtml); отменяет +20 Базы в thresholdParts живьём.
    sabreSecondAttack: el("#atk-sabre-second-attack")?.checked || false,
    // Кромсающее, Оружие Наследия (wdbc-1rno.35, стр. 427), второе
    // предложение — галочка видна только при наличии Мутации и Очков
    // Бесчестия (attack-dialog.mjs::legacyCleavingHtml).
    legacyCleavingRoll: el("#atk-legacy-cleaving")?.checked || false,
    aimVal:     el("#atk-aim")?.value,
    aimPenalty: attr("#atk-aim option:checked", "penalty"),
    // Кого выцеливают в паре «всадник + скакун» и во что это обходится. Штраф
    // берётся только вместе с зоной прицела: не-Избирательная атака никого не
    // выцеливает вовсе — там попадание делится по дублю (стр. 478).
    mountPick:    el("#atk-mount")?.value || "",
    mountPenalty: el("#atk-aim")?.value
      ? (parseInt(el("#atk-mount option:checked")?.dataset?.penalty) || 0) : 0,
    // Сторона брони техники и Избирательная атака в Корму (wdbc-kp1o) — сырые
    // значения формы; итоговую сторону/штраф с учётом запрета Шагоходу в
    // рукопашной (стр. Ходовой п.9) считает resolveVehicleSide в attack-dialog.mjs.
    vehicleSide:       el("#atk-vehicle-side")?.value || "",
    vehicleRearCalled: on("#atk-vehicle-rear-called"),
    // Прицеливание (wdbc-1rno.5): больше не поле формы — HUD-действие
    // ДО открытия этого окна, читатели используют ctx.currentAiming/
    // ctx.aimingBonus (attack-dialog.mjs), не readAttackForm.
    // off — ключ пункта меню: по нему чек снимает галочку крестиком.
    sitParts:   sitCounted.map(cb => ({ label: cb.dataset.name, value: parseInt(cb.dataset.value) || 0, off: cb.disabled ? "" : cb.dataset.mod })),
    sitMods:    sitCounted.reduce((n, cb) => n + (parseInt(cb.dataset.value) || 0), 0),
    ammoSel,
    ammoMods:   ammoSel.reduce((n, c) => n + (c.atk || 0), 0),
    ruleMods, ruleParts, halvePenalty,
    allOut,
    extraBonus: allOut ? 20 : 0,
    autoHit: on("#atk-autohit"),
    // Атака Ненависти (Кхорн, корбук 438): отметка «до теста» — на броске
    // тратит Очко Бесчестия и засчитывает WS/BS с 1 Успехом.
    hateAttack: on("#atk-hate"),
    // Усиление за Очки Бесчестия (core-10 п.3): сколько Очков, +10 каждое; списание — при броске.
    infamyBoost: Math.max(0, parseInt(el("#infamy-boost")?.value) || 0),
    shortRange: on("#atk-shortrange"),
    // Карабин (wdbc-z56a): нужен на исполнении броска, чтобы дать цели +10
    // вместо +30 на Уклонение — см. #atk-melee-shot в specificMods выше.
    meleeShot:  on("#atk-melee-shot"),
    // Выстрел в упор (строка «Дистанция в упор») и Выпуск Батареи (rules/batpack-dump.mjs).
    pointBlank: on("#atk-point-blank"),
    // Отмеченная полоса дистанции (Короткая/Дальняя/…) — урон модов по дистанции (И-2).
    rangeBand: form.querySelector?.(".atk-mod-cb[data-band]:checked")?.dataset?.band ?? "",
    batpackDump: on("#atk-batpack"),
    // Скрытая атака (стр. 12, wdbc-x1nz.2.29): «Избегание невозможно от
    // атаки, о которой цель не знает» — см. #atk-mod-hidden в commonMods выше.
    hiddenAttack: on("#atk-mod-hidden"),
    // Взятие Врасплох (стр. 32, wdbc-1rno.3) — см. #atk-mod-surprised в
    // commonMods (sheets/attack/mods.mjs): именованный флаг нужен Quiet
    // Elimination и подобным находкам, не только сумме в общий Порог.
    targetSurprised: on("#atk-mod-surprised"),
    // Прицеливание при «Обе руки» (стр. 12, wdbc-x1nz.2.41): «только ОДНА из
    // атак получает бонус» — выбор руки, по умолчанию основная (списка может
    // не быть в форме вовсе, если Прицеливание не активно — тогда "main").
    aimHand: el("#atk-aim-hand")?.value || "main",
    // Перемены (Change, стр. 74 Книги Аэльдари): цель бездушна/техника → +X Pen.
    changeSoulless: on("#atk-change-soulless"),
    weaponOff:  on("#atk-weaponoff"),
    maximal:    on("#atk-maximal"),
    // Спаренный залп: галочки нет в форме (не Спаренное) — undefined, атака решает сама.
    twinVolley: el("#atk-twin-volley") ? on("#atk-twin-volley") : undefined,
    plasmaBlast: on("#atk-plasma-blast"),
    bandIdx:    Number(el("#atk-band")?.value ?? -1),
    stanceKey, baseKey, maneuverKey, gripKey: gripKeySel, profIdx: profIdxSel, length: lengthSel
  };
}
