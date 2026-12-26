// module/sheets/tabs/combat.mjs
//
// Вкладка БОЙ: состязательные приёмы, кнопка атаки у оружия, лечение, Очки
// Боли Друкхари и Стойка. Обычные Приёмы и База выбираются прямо в диалоге
// атаки (attack-dialog.mjs) и своих кнопок на этой вкладке не имеют — кроме
// Базы «Натиск», у которой есть быстрая кнопка на панели ДВИЖЕНИЕ
// (declareCharge, module/combat/movement-actions.mjs). Стойка персистентна на
// акторе (system.meleeStance), диалог её только читает как стартовое
// значение, поэтому своя кнопка здесь тоже есть (клик пишет то же поле, что
// и диалог — расхождения не будет).
// Состязания (Повалить/Финт/Давление/Напролом) — отдельный встречный тест без
// диалога атаки вовсе (combat/techniques.mjs), поэтому свои кнопки сохраняют.
//
// Функции принимают актора, а не лист. Свёртка «Состязаний» осталась на листе:
// это состояние окна, а не актора.

import { sturdyResistMods } from "../../rules/sturdy.mjs";
import { MELEE_CONTESTS, parseGrips, gripManeuverBonus } from "../../constants/combat.mjs";
import { equippedMeleeWeapon } from "../../combat/equipped-melee.mjs";
import { currentMeleeGrip } from "../../rules/hands.mjs";
import { showAttackDialog } from "../attack-dialog.mjs";
import { _showContestDialog } from "../../combat/techniques.mjs";
import { showGrappleDialog } from "../../combat/grapple.mjs";
import { rollRecognizeStance } from "../../combat/recognize-stance.mjs";
import { stealFromTarget } from "../../combat/rig-steal.mjs";
import { beginTargeting } from "../../combat/aim.mjs";
import { meleeStanceAllowed } from "../../rules/melee-stance-gate.mjs";
import { showHealingDialog } from "./healing.mjs";
import { showExtinguishDialog } from "../../combat/extinguish.mjs";
import { toggleSuffocationMode } from "../../combat/condition-ticks.mjs";
import { showDelegateTestPicker } from "../../rules/delegate-test.mjs";
import { painChange, openPainSoulBurnDialog } from "./pain.mjs";
import { showTortureDialog } from "../../apps/torture.mjs";
import { tryEnterRage } from "../../combat/frenzy.mjs";
import { attemptRageExit } from "../../combat/rage-behavior.mjs";
import { avatarOfSlaughterAvailable, applyAvatarOfSlaughter } from "../../combat/avatar-of-slaughter.mjs";
import { provokeNails, useRedStreak } from "../../combat/khorne-berserker.mjs";
import { dreadWailAvailable } from "../../combat/dread-wail.mjs";
import { toggleDirgeOfDespair, applyWallOfDiscord, showSingForMeDialog } from "../../combat/noise-marine.mjs";
import { showDistilledTormentDialog } from "../../combat/distilled-torment.mjs";
import { activateInfectiousMiasma, startRotsmith, blessedTouch, startWasteland } from "../../combat/plague-marine.mjs";
import { startGolemCreation, bindNexus, useRebornInDust, useInfernalShells } from "../../combat/rubric-sorcerer.mjs";
import { useIronCage, forgeSigil, useCellOfShame, useEmpyreanWhip, useForgeOfOne, useRunDown } from "../../combat/warpsmith.mjs";
import { useTruePrayer, buildMonument, convertNpc, makeFaithful, useLitanyOfChaos, useLayOnHands, useMartyr, useMortalInstrument } from "../../combat/dark-apostle.mjs";
import { useHuntersSight } from "../../combat/master-of-executions.mjs";
import { showDreadWailDialog } from "../../apps/dread-wail-dialog.mjs";
import { resplendentRaimentAvailable } from "../../combat/resplendent-raiment.mjs";
import { showResplendentRaimentDialog } from "../../apps/resplendent-raiment-dialog.mjs";
import { adrenalineRushAvailable, applyAdrenalineRush } from "../../combat/adrenaline-rush.mjs";
import { applyCaution } from "../../combat/caution.mjs";
import { toggleArmourMonger } from "../../combat/armour-monger.mjs";
import { applyHunkerDown } from "../../combat/hunker-down.mjs";
import { applyFlourishDance } from "../../combat/flourish-dance.mjs";
import { boneSongAvailable, applyBoneSongSingle, applyBoneSongArea } from "../../combat/bone-song.mjs";
import {
  primalHowlAvailable, applyPrimalHowl,
  warpTaintedAuraAvailable, applyWarpTaintedAura,
  riteOfSelfSacrificeAvailable, applyRiteOfSelfSacrifice,
  hexMarkedPreyAvailable, applyHexMarkedPrey,
  boneRuneEtchingAvailable, showBoneRuneEtchingText,
  ritualBloodlettingAvailable, applyRitualBloodletting
} from "../../combat/beastman-shaman.mjs";
import { preservationAvailable, applyPreservationSingle, applyPreservationArea } from "../../combat/preservation.mjs";
import { songOfSwiftnessAvailable, applySongOfSwiftnessSingle, applySongOfSwiftnessArea } from "../../combat/song-of-swiftness.mjs";
import { showWraithboneSongDialog } from "../../apps/wraithbone-song-dialog.mjs";
import { reformationSongAvailable } from "../../combat/reformation-song.mjs";
import { showReformationSongDialog } from "../../apps/reformation-song-dialog.mjs";
import { conjureWraithAvailable, applyConjureWraith } from "../../combat/conjure-wraith.mjs";
import { useDisabledArmourPeriodicTest, promptDisabledArmourForkTest } from "../../combat/armor-mods.mjs";
import { useInventoryOverloadPeriodicTest } from "../../combat/encumbrance.mjs";
import { useGangrenePeriodicTest } from "../../combat/gangrene.mjs";
import { useRadiationSicknessTest } from "../../combat/radiation.mjs";
import { repairArmorCorrosion, extractPiercingWound, applyCripplingTrigger } from "../../combat/damage.mjs";
import { rollClearJam, rollRestoreJammedAmmo } from "../../combat/clear-jam.mjs";
import { repairDestroyedWeapon, juryRigWeapon, fullRepairJuryRigged } from "../../combat/weapon-repair.mjs";
import { declareBrace } from "../../combat/brace-weapon.mjs";
import { showDamageOnlyDialog } from "../../combat/damage-only-roll.mjs";
import { spendActionPoints, spendReaction, resetActionEconomy } from "../../combat/action-economy.mjs";
import { attackedThisTurn } from "../../rules/turn-flags.mjs";
import { resolveFeintSuccess, resolvePressSuccess } from "../../combat/feint-press.mjs";
import { fireThreatWeapon } from "../../rules/gunner-talents.mjs";
import { resolveBulldozeSuccess, bulldozeForbidden, bulldozeSizePenalty } from "../../combat/bulldoze.mjs";
import { resolveKnockdownSuccess, knockdownForbidden, knockdownSizePenalty, knockdownResistMods } from "../../combat/knockdown.mjs";
import {
  beginSustainedAction, continueSustainedAction, passSustainedCheckpoint,
  interruptSustained, clearSustainedAction
} from "../../combat/sustained-action.mjs";
import { declareDelay } from "../../combat/delay-action.mjs";
import { grantRecoilBonus } from "../../combat/recoil-pool.mjs";
import { triggerSpiritTalk } from "../../combat/spirit-talk.mjs";
import { triggerDeadlyEffectiveness } from "../../combat/deadly-effectiveness.mjs";
import { triggerBowToAudience } from "../../combat/bow-to-audience.mjs";
import { triggerSavior } from "../../combat/savior.mjs";
import { triggerShowOff } from "../../combat/show-off.mjs";
import { releaseBinding } from "../../combat/blade-binding.mjs";
import {
  declareHalfMove, declareFullMove, declareCharge, declareRun, declareHalfStep,
  showClimbDialog, showJumpDialog, showSwimDialog, showFallDialog, showFlightDialog,
  showMarchDialog
} from "../../combat/movement-actions.mjs";
import { on } from "../../helpers/utils.mjs";
import { willowBonus } from "../../rules/psy-creatures.mjs";

export function activateCombatListeners(root, actor) {

  on(root, ".weapon-attack-roll", "click", ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item) return;
    // Стрельба по клику: у стрелкового/метательного оружия без уже выбранной
    // цели — сперва прицеливание перекрестием, диалог откроется по выбору цели.
    // Ближний бой и уже назначенная цель — сразу диалог (прежнее поведение).
    const isRanged = item.system?.weaponClass && item.system.weaponClass !== "melee";
    const hasTarget = (game.user?.targets?.size ?? 0) > 0;
    if (isRanged && !hasTarget && canvas?.ready) {
      beginTargeting(actor, item, () => showAttackDialog(actor, item));
    } else {
      showAttackDialog(actor, item);
    }
  });

  // Встроенный ствол рукопашного (Древкопушка/Ствол-рукоятка): выстрел — окно атаки сразу с профилем ствола;
  // перезарядка — магазин этого профиля (combat/reload.mjs, свой ствол профиля).
  on(root, ".weapon-integrated-attack", "click", ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    const profileIdx = Number(ev.currentTarget.dataset.profileIdx);
    if (!item || !Number.isInteger(profileIdx)) return;
    const open = () => showAttackDialog(actor, item, { profileIdx });
    if ((game.user?.targets?.size ?? 0) === 0 && canvas?.ready) beginTargeting(actor, item, open);
    else open();
  });
  on(root, ".weapon-integrated-reload", "click", async ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    const profileIdx = Number(ev.currentTarget.dataset.profileIdx);
    if (!item || !Number.isInteger(profileIdx)) return;
    const { _reloadWeapon } = await import("../../combat/reload.mjs");
    await _reloadWeapon(actor, item, { profileIdx });
  });

  // Бросок дальнобойного оружия БЕЗ цели (тестовый или «на глазок»): открывает
  // тот же диалог атаки напрямую, минуя перекрестие прицеливания — авто-расчёт
  // по защите цели (Уклонение/Парирование) просто не заполняется, порог и урон
  // считаются как обычно. Раньше единственный путь к «без цели» был спрятан
  // за скрытой горячей клавишей Пробел внутри прицеливания (module/combat/aim.mjs).
  on(root, ".weapon-attack-notarget", "click", ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item) return;
    showAttackDialog(actor, item);
  });

  // Урон напрямую, мимо броска атаки (wdbc-6rj): с целью (из выбранных
  // токенов или вручную) или без, со своим модификатором и числом попаданий —
  // см. заголовок combat/damage-only-roll.mjs про то, чего эта кнопка
  // сознательно НЕ считает.
  on(root, ".weapon-damage-roll", "click", ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item) return;
    showDamageOnlyDialog(actor, item);
  });

  // ── Лечение и Очки Боли ──────────────────────────────────────────────────
  on(root, ".wounds-heal-btn", "click", () => showHealingDialog(actor));
  // Снять медика с ухода (wdbc-x1nz.2.104) — период идёт дальше без него.
  on(root, ".wounds-care-stop", "click", () => actor.update({ "system.healing.caregiver": "" }));
  // Делегирование (wdbc-uez7): актор с этой кнопки — ЦЕЛЬ эффекта (пациент),
  // не исполнитель — тот выбирается уже в самом пикере.
  on(root, ".wounds-request-heal-btn", "click", () =>
    showDelegateTestPicker(actor, { title: "Попросить лечение", kind: "healing", label: "Лечение", buttonLabel: "Открыть Лечение" }));

  // Тушение Горения (wdbc-x1nz.2.93) и режим Удушья (wdbc-x1nz.2.94) — рядом
  // с Лечением: тег Состояния свою кнопку действия не несёт (вкладка Тело —
  // только снять/уровень).
  on(root, ".wounds-extinguish-btn", "click", () => showExtinguishDialog(actor));
  on(root, ".wounds-suffocation-mode-btn", "click", () => toggleSuffocationMode(actor));

  // ── Перевес выключенной силовой брони: тест раз в T.b часов (стр. 233) ──
  on(root, ".disabled-armour-periodic-test-btn", "click", () => useDisabledArmourPeriodicTest(actor));
  on(root, ".disabled-armour-fork-test-btn", "click", () => promptDisabledArmourForkTest(actor));

  // ── Перевес общего инвентаря: тест раз в T.b часов (стр. 27) ────────────
  on(root, ".inventory-overload-periodic-test-btn", "click", () => useInventoryOverloadPeriodicTest(actor));

  // ── Гангрена: урон T раз в T.b×2 часов (стр. 30-31, wdbc-r5o7.5) ────────
  on(root, ".gangrene-periodic-test-btn", "click", () => useGangrenePeriodicTest(actor));

  // ── Лучевая болезнь: урон T раз в 8 часов (стр. 30-31, wdbc-r5o7.6) ─────
  on(root, ".radiation-sickness-test-btn", "click", () => useRadiationSicknessTest(actor));

  on(root, ".pain-absorb-btn", "click", () => painChange(actor, +1, "absorb"));
  on(root, ".pain-spend-btn", "click", () => painChange(actor, -1, "spend"));
  on(root, ".pain-soulburn-btn", "click", () => openPainSoulBurnDialog(actor));
  on(root, ".skillful-torture-btn", "click", () => showTortureDialog(actor, { skillful: true }));
  // Общая Пытка для всех (3-dc87): встречный тест + Мучитель.
  on(root, ".torture-btn", "click", () => showTortureDialog(actor));

  // ── Ярость: лимит повторного входа за бой (wdbc-sk8s, wdbc-sh3qt, module/combat/frenzy.mjs) ──
  // «Однажды выйдя, нельзя войти снова до конца боя» — для любого персонажа, снимается
  // Чертой Butcher's Nails/Гвозди Мясника. Тумблер сам по себе (system.inRage) сохраняется
  // формой Foundry как обычно; отметку выхода пишет хук updateActor (hooks.mjs), гейт входа
  // для остальных источников — preUpdateActor (warhammer-dbc.mjs), здесь же отказ с откатом галочки.
  on(root, ".rage-toggle input", "change", async ev => {
    const checked = ev.currentTarget.checked;
    if (checked) {
      // Слушатель висит на input, а лист (ApplicationV2, submitOnChange) — на
      // form: без stopPropagation форма сабмитнула бы inRage:true из DOM
      // СЛЕДОМ за нашим откатом, и гейт молча проигрывал бы гонку. Вход платный (ОД,
      // Огонь в Крови — полудействие) и асинхронный, поэтому значение пишем сами.
      ev.stopPropagation();
      const input = ev.currentTarget;
      const entry = await tryEnterRage(actor);
      if (!entry.ok) {
        input.checked = false;
        ui.notifications.warn(entry.reason);
        await actor.update({ "system.inRage": false });
        return;
      }
      if (entry.cost > 0) ui.notifications.info(`«${actor.name}»: вход в Ярость — ${entry.cost} ОД.`);
      await actor.update({ "system.inRage": true });
    }
  });
  // Кнопка «Выйти из Ярости»: тест W+0 с бонусами книги (combat/rage-behavior.mjs::attemptRageExit).
  on(root, ".rage-exit-btn", "click", ev => { ev.preventDefault(); return attemptRageExit(actor); });

  // ── Аватар Резни (wdbc-sk8s, module/combat/avatar-of-slaughter.mjs) ──────
  on(root, ".avatar-of-slaughter-btn", "click", async () => {
    if (!avatarOfSlaughterAvailable(actor)) {
      return ui.notifications.warn("Аватар Резни уже использован в этом бою.");
    }
    const target = [...(game.user?.targets ?? [])][0]?.actor ?? null;
    if (!target) return ui.notifications.warn("Наведите таргет (T) на видимого противника.");
    await applyAvatarOfSlaughter(actor, target);
  });

  // ── Берсерк Кхорна (Sahara 1-54b9, module/combat/khorne-berserker.mjs) ─────
  on(root, ".butchers-nails-btn", "click", async () => {
    await provokeNails(actor);
  });
  on(root, ".red-streak-btn", "click", async () => {
    await useRedStreak(actor);
  });

  // ── Грозный Вопль (wdbc-sk8s, module/combat/dread-wail.mjs) ──────────────
  on(root, ".dread-wail-btn", "click", async () => {
    if (!dreadWailAvailable(actor)) {
      return ui.notifications.warn("Грозный Вопль уже использован максимум раз в этом бою.");
    }
    await showDreadWailDialog(actor);
  });

  // ── Шумовой Десантник (Sahara 1-54b9, module/combat/noise-marine.mjs) ─────
  on(root, ".dirge-of-despair-btn", "click", async () => {
    await toggleDirgeOfDespair(actor);
  });
  on(root, ".wall-of-discord-btn", "click", async () => {
    const token = actor.getActiveTokens?.(false, true)?.[0] ?? null;
    await applyWallOfDiscord(actor, token);
  });
  on(root, ".sing-for-me-btn", "click", async () => {
    await showSingForMeDialog(actor);
  });
  on(root, ".distilled-torment-btn", "click", async () => {
    await showDistilledTormentDialog(actor);
  });

  // ── Чумной Десантник (Sahara 1-54b9, module/combat/plague-marine.mjs) ─────
  on(root, ".infectious-miasma-btn", "click", async () => {
    await activateInfectiousMiasma(actor);
  });
  on(root, ".rotsmith-btn", "click", async () => {
    await startRotsmith(actor);
  });
  on(root, ".blessed-touch-btn", "click", async () => {
    await blessedTouch(actor);
  });
  on(root, ".walking-wasteland-btn", "click", async () => {
    await startWasteland(actor);
  });

  // ── Колдун Рубрики (Sahara 1-54b9, module/combat/rubric-sorcerer.mjs) ─────
  on(root, ".golem-create-btn", "click", async () => {
    await startGolemCreation(actor);
  });
  on(root, ".nexus-bind-btn", "click", async () => {
    await bindNexus(actor);
  });
  on(root, ".reborn-in-dust-btn", "click", async () => {
    await useRebornInDust(actor);
  });
  on(root, ".infernal-shells-btn", "click", async () => {
    await useInfernalShells(actor);
  });

  // ── Тёмный Апостол (Sahara 1-54b9, module/combat/dark-apostle.mjs) ────────
  on(root, ".apostle-true-prayer-btn", "click", async () => { await useTruePrayer(actor); });
  on(root, ".apostle-monument-btn", "click", async () => { await buildMonument(actor); });
  on(root, ".apostle-convert-btn", "click", async () => { await convertNpc(actor); });
  on(root, ".apostle-faithful-btn", "click", async () => { await makeFaithful(actor); });
  on(root, ".apostle-litany-btn", "click", async () => { await useLitanyOfChaos(actor); });
  on(root, ".apostle-lay-on-hands-btn", "click", async () => { await useLayOnHands(actor); });
  on(root, ".apostle-martyr-btn", "click", async () => { await useMartyr(actor); });
  on(root, ".apostle-mortal-btn", "click", async () => { await useMortalInstrument(actor); });

  // ── Мастер Казней (Sahara 1-54b9, module/combat/master-of-executions.mjs) ───
  on(root, ".hunter-sight-btn", "click", async () => { await useHuntersSight(actor); });

  on(root, ".warpsmith-cage-btn", "click", async () => { await useIronCage(actor); });
  on(root, ".warpsmith-sigil-btn", "click", async () => { await forgeSigil(actor); });
  on(root, ".warpsmith-cell-btn", "click", async () => { await useCellOfShame(actor); });
  on(root, ".warpsmith-whip-btn", "click", async () => { await useEmpyreanWhip(actor); });
  on(root, ".warpsmith-forge-btn", "click", async () => { await useForgeOfOne(actor); });
  on(root, ".warpsmith-rundown-btn", "click", async () => { await useRunDown(actor); });

  // ── Блистательные Одеяния (wdbc-sk8s, module/combat/resplendent-raiment.mjs) ──
  on(root, ".resplendent-raiment-btn", "click", async () => {
    if (!resplendentRaimentAvailable(actor)) {
      return ui.notifications.warn("Блистательные Одеяния уже использованы в этом бою/сцене.");
    }
    await showResplendentRaimentDialog(actor);
  });

  // ── Прилив Адреналина (wdbc-ks1r, module/combat/adrenaline-rush.mjs) ────
  on(root, ".adrenaline-rush-btn", "click", async () => {
    if (!adrenalineRushAvailable(actor)) {
      return ui.notifications.warn("Прилив Адреналина уже использован в этом бою/сцене.");
    }
    await applyAdrenalineRush(actor);
  });

  // ── Размашистый Танец (Талант Избегания, module/combat/flourish-dance.mjs) ──
  on(root, ".flourish-dance-btn", "click", async () => {
    await applyFlourishDance(actor);
  });

  // ── Бронник: тумблер «Броня обслужена сегодня» (module/combat/armour-monger.mjs) ──
  on(root, ".armour-monger-btn", "click", async () => {
    await toggleArmourMonger(actor);
  });

  // ── Залегание (Талант Стойкости, module/combat/hunker-down.mjs) ─────────
  on(root, ".hunker-down-btn", "click", async () => {
    await applyHunkerDown(actor);
  });

  // ── Осторожность (Талант Избегания, module/combat/caution.mjs) ──────────
  on(root, ".caution-btn", "click", async () => {
    await applyCaution(actor);
  });

  // ── Певцы Кости (wdbc-sk8s, module/combat/{bone-song,preservation,song-of-swiftness}.mjs) ──
  on(root, ".bone-song-btn", "click", async () => {
    if (!boneSongAvailable(actor)) {
      return ui.notifications.warn("Костяная Песня уже использована максимум раз в этой сессии.");
    }
    await showWraithboneSongDialog(actor, {
      title: "Костяная Песня", applySingle: applyBoneSongSingle, applyArea: applyBoneSongArea
    });
  });
  on(root, ".preservation-btn", "click", async () => {
    if (!preservationAvailable(actor)) {
      return ui.notifications.warn("Защита уже использована максимум раз в этой сессии.");
    }
    await showWraithboneSongDialog(actor, {
      title: "Защита", applySingle: applyPreservationSingle, applyArea: applyPreservationArea
    });
  });
  on(root, ".song-of-swiftness-btn", "click", async () => {
    if (!songOfSwiftnessAvailable(actor)) {
      return ui.notifications.warn("Песня Стремительности уже использована максимум раз в этой сессии.");
    }
    await showWraithboneSongDialog(actor, {
      title: "Песня Стремительности", applySingle: applySongOfSwiftnessSingle, applyArea: applySongOfSwiftnessArea
    });
  });
  on(root, ".reformation-song-btn", "click", async () => {
    if (!reformationSongAvailable(actor)) {
      return ui.notifications.warn("Reformation Song / Песня Изменений уже использована максимум раз в этой сессии.");
    }
    await showReformationSongDialog(actor);
  });

  // ── Шаман Зверолюдей (wdbc-xxb7, module/combat/beastman-shaman.mjs) ─────
  on(root, ".primal-howl-btn", "click", async () => {
    if (!primalHowlAvailable(actor)) return ui.notifications.warn("Первобытный Вой уже использован в этом бою.");
    const token = actor.getActiveTokens?.(false)?.[0]?.document ?? null;
    if (!token) return ui.notifications.warn("Разместите токен персонажа на сцене.");
    await applyPrimalHowl(actor, token);
  });
  on(root, ".warp-tainted-aura-btn", "click", async () => {
    if (!warpTaintedAuraAvailable(actor)) return ui.notifications.warn("Аура Скверны уже использована в этот час.");
    const token = actor.getActiveTokens?.(false)?.[0]?.document ?? null;
    if (!token) return ui.notifications.warn("Разместите токен персонажа на сцене.");
    await applyWarpTaintedAura(actor, token);
  });
  on(root, ".rite-of-self-sacrifice-btn", "click", async () => {
    if (!riteOfSelfSacrificeAvailable(actor)) return;
    await applyRiteOfSelfSacrifice(actor);
  });
  on(root, ".hex-marked-prey-btn", "click", async () => {
    if (!hexMarkedPreyAvailable(actor)) return;
    const target = [...(game.user?.targets ?? [])][0]?.actor ?? null;
    await applyHexMarkedPrey(actor, target);
  });
  on(root, ".bone-rune-etching-btn", "click", async () => {
    if (!boneRuneEtchingAvailable(actor)) return;
    await showBoneRuneEtchingText(actor);
  });
  on(root, ".ritual-bloodletting-btn", "click", async () => {
    if (!ritualBloodlettingAvailable(actor)) return;
    const token = actor.getActiveTokens?.(false)?.[0]?.document ?? null;
    if (!token) return ui.notifications.warn("Разместите токен персонажа на сцене.");
    await applyRitualBloodletting(actor, token);
  });

  // ── Вызвать Психокость (wdbc-sk8s, module/combat/conjure-wraith.mjs) ────
  on(root, ".conjure-wraith-item-btn", "click", async () => {
    if (!conjureWraithAvailable(actor)) {
      return ui.notifications.warn("Вызвать Психокость уже использовано максимум раз в этой сессии.");
    }
    await applyConjureWraith(actor, "item");
  });
  on(root, ".conjure-wraith-weapon-btn", "click", async () => {
    if (!conjureWraithAvailable(actor)) {
      return ui.notifications.warn("Вызвать Психокость уже использовано максимум раз в этой сессии.");
    }
    await applyConjureWraith(actor, "weapon");
  });

  // Хват текущего надетого рукопашного к Приёму этого Состязания (стр. 39,
  // wdbc-x1nz.2.68): Об → Финт +10 (хват сам по себе), 2р как вторичный хват
  // одноручного → Повалить +10. Тот же реестр (GRIPS.maneuverBonus/
  // secManeuverBonus), что читает Оглушить в обычном диалоге атаки
  // (sheets/attack/selection.mjs) — Финт/Повалить идут отдельным Состязанием
  // без диалога атаки вовсе, поэтому бонус подсказывается сюда, в
  // defaultMod (редактируемое поле, как штраф за Размер ниже).
  function contestGripBonus(maneuverKey) {
    const weapon = equippedMeleeWeapon(actor);
    if (!weapon || weapon.system?.weaponClass !== "melee") return 0;
    // Фоллбэк «1р» на пустой sys.grips — тот же, что у currentMeleeGrip
    // (module/rules/hands.mjs), иначе оружие без заполненного grips ложно
    // считалось бы вторичным хватом (wdbc-x1nz.2.68, см. defense.mjs).
    const primary = parseGrips(weapon.system?.grips)[0] || "1р";
    const current = currentMeleeGrip(weapon);
    return gripManeuverBonus(current, maneuverKey, current !== primary);
  }

  // ── Состязания (Повалить/Финт/Давление/Напролом) ─────────────────────────
  // Эффект победы Финта/Давления (стр. 31, wdbc-x1nz.2.65) подмешивается
  // здесь, не в constants/combat.mjs — та запись чистые данные, как и все
  // остальные MELEE_CONTESTS, функция ей не место (тот же приём, что
  // grapple.mjs делает своим отдельным ALL_TESTS для «Заломить»).
  on(root, ".technique-btn", "click", ev => {
    const key = ev.currentTarget.dataset.technique;
    const base = MELEE_CONTESTS[key];
    if (!base) return;
    if (key === "feint") {
      const gripBonus = contestGripBonus("feint");
      return _showContestDialog(actor, { ...base, onSuccess: resolveFeintSuccess,
        defaultMod: gripBonus,
        note: gripBonus ? `${base.note} Обратный Хват: +${gripBonus}.` : base.note });
    }
    if (key === "press") {
      // Огневая Угроза (rules/gunner-talents.mjs): со стрелковым оружием в руках Давление можно вести через BS
      // вместо WS — тогда следовать за целью нельзя. BS ставится выбором по умолчанию; игрок вправе взять WS.
      const threatGun = fireThreatWeapon(actor);
      if (!threatGun) return _showContestDialog(actor, { ...base, onSuccess: resolvePressSuccess });
      return _showContestDialog(actor, { ...base, defaultChar: "bs",
        modLabel: "BS vs WS (Огневая Угроза)",
        note: `${base.note} Огневая Угроза: стрельба по BS из «${threatGun.name}», но за целью следовать нельзя (если выбрана WS — как обычно).`,
        onSuccess: (a, o) => resolvePressSuccess(a, { ...o, noFollow: o?.side?.char === "bs" }) });
    }
    if (key === "knockdown") {
      // Повалить (стр. 14, wdbc-x1nz.2.66.5): нельзя против цели на 2+
      // Размера крупнее — диалог не открывается вовсе (тот же принцип, что
      // у Напролома/Захвата — книга говорит «нельзя проводить»). Штраф −10×
      // разница Размера — подсказан в Доп. модификаторе для инициатора,
      // только когда МЕНЬШЕ он сам (симметричный случай не покрыт, см.
      // module/combat/knockdown.mjs).
      const target = [...(game.user?.targets ?? [])][0]?.actor ?? null;
      if (target && knockdownForbidden(actor, target)) {
        return ui.notifications.warn(`⚠️ Повалить: нельзя проводить против ${target.name} — цель на 2+ Размера крупнее (стр. 14).`);
      }
      const sizePenalty = target ? knockdownSizePenalty(actor, target) : 0;
      const gripBonus = contestGripBonus("knockdown");
      const noteParts = [base.note];
      if (sizePenalty) noteParts.push(`Подсказанный штраф за Размер: ${sizePenalty}.`);
      if (gripBonus) noteParts.push(`Двуручный Хват вторичный: +${gripBonus}.`);
      return _showContestDialog(actor, { ...base, onSuccess: resolveKnockdownSuccess,
        resistMods: (opp, me) => knockdownResistMods(me, opp),
        defaultMod: sizePenalty + gripBonus,
        note: noteParts.join(" ") });
    }
    if (key === "bulldoze") {
      // Напролом (стр. 31, wdbc-x1nz.2.65): жёсткий запрет против цели на
      // 1+ Размер крупнее — диалог не открывается вовсе (не «бросок пройдёт,
      // эффект спишется вручную», как у Обезоружить — книга говорит именно
      // «нельзя ПРОВОДИТЬ»). Штраф −10×разница Размера у МЕНЬШИХ целей —
      // подсказан в Доп. модификаторе, поле остаётся редактируемым.
      // Встречный тест против КАЖДОГО врага на пути (все цели под прицелом,
      // wdbc-x1nz.2.73); меньшие получают −10 за уровень разницы на свой
      // бросок сопротивления, а не инициатор.
      const foes = [...(game.user?.targets ?? [])].map(t => t.actor).filter(Boolean);
      const bigger = foes.find(t => bulldozeForbidden(actor, t));
      if (bigger) {
        return ui.notifications.warn(`⚠️ Напролом: нельзя проводить против ${bigger.name} — цель на 1+ Размер крупнее (стр. 31).`);
      }
      return _showContestDialog(actor, { ...base, onSuccess: resolveBulldozeSuccess,
        resistMods: (opp, me) => {
          const p = bulldozeSizePenalty(me, opp);
          return [...(p ? [{ label: "меньше Размером", value: p }] : []), ...sturdyResistMods(opp, "knockdown")];
        } });
    }
    if (key === "disarm") {
      // Обезоружить (core «Приёмы»): «С кнутом или кистенём — +10» — по категории оружия в руке, в Доп. модификатор.
      const w = [...(actor.items ?? [])].find(i => i.type === "weapon" && i.system?.equipped && ["Кнут", "Кистень"].includes(i.system.meleeCategory));
      // Аспект Ивы древесного духа: +20/+30 (rules/psy-creatures.mjs).
      const willow = willowBonus(actor);
      if (w || willow) return _showContestDialog(actor, { ...base, defaultMod: (w ? 10 : 0) + willow,
        note: `${base.note}${w ? ` ${w.system.meleeCategory} в руке: +10 уже в Доп. модификаторе.` : ""}${willow ? ` Аспект Ивы: +${willow} уже в Доп. модификаторе.` : ""}` });
    }
    _showContestDialog(actor, base);
  });

  // ── Стойка — то же actor.update, что читает как стартовое значение и
  // умеет сменить на разовый бросок диалог атаки (attack-dialog.mjs):
  // клик здесь виден и там, и наоборот, без отдельной синхронизации.
  // Стр. 31, wdbc-x1nz.2.64: «нельзя после рукопашной атаки» — кнопка уже
  // disabled в разметке (character-context.mjs::stanceLocked), это второй
  // рубеж на случай устаревшего рендера листа у другого клиента.
  on(root, ".technique-btn-stance", "click", ev => {
    const key = ev.currentTarget.dataset.stance;
    if (!key) return;
    if (attackedThisTurn(actor).some(id => actor.items.get(id)?.system?.weaponClass === "melee")) {
      return ui.notifications.warn("⚠️ Стр. 31: Смену Стойки нельзя проводить после рукопашной атаки в этом Ходу.");
    }
    // Недоступная Стойка уже не должна была отрисоваться (character-context.mjs
    // ::combatStanceOptions) — это второй рубеж на случай устаревшего рендера
    // листа у другого клиента, тот же принцип, что у stanceLocked выше.
    if (key !== actor.system.meleeStance && !meleeStanceAllowed(actor, key)) {
      return ui.notifications.warn("⚠️ Эта Стойка недоступна: не подходит оружие/Баланс, нет Тренировки, или персонаж не в пешем бою (стр. 15).");
    }
    actor.update({ "system.meleeStance": key });
  });

  // ── Свойства оружия wdbc-plsf: Corrosive/Piercing/Crippling — блок под
  // бронёй на этой же вкладке (character-context.mjs hasWeaponPropWounds).
  on(root, ".wh-sheet-corrosion-repair-btn", "click", ev => {
    repairArmorCorrosion(actor, ev.currentTarget.dataset.loc);
  });
  on(root, ".wh-sheet-clear-jam-btn", "click", ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) rollClearJam(actor, item);
  });
  // Починить уничтоженное оружие (system.destroyed — Выпуск Батареи, Расплавление…): combat/weapon-repair.mjs.
  on(root, ".wh-sheet-repair-destroyed-btn", "click", ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) repairDestroyedWeapon(actor, item);
  });
  // На Честном Слове (rules/jury-rigging.mjs): быстрая починка и полный ремонт после неё.
  on(root, ".wh-sheet-jury-rig-btn", "click", ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) juryRigWeapon(actor, item);
  });
  on(root, ".wh-sheet-full-repair-btn", "click", ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) fullRepairJuryRigged(actor, item);
  });
  on(root, ".wh-sheet-restore-ammo-btn", "click", ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) rollRestoreJammedAmmo(actor, item);
  });
  on(root, ".wh-sheet-brace-btn", "click", ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) declareBrace(actor, item);
  });
  on(root, ".wh-sheet-piercing-extract-btn", "click", ev => {
    extractPiercingWound(actor, ev.currentTarget.dataset.loc);
  });
  on(root, ".wh-sheet-crippling-trigger-btn", "click", ev => {
    const ds = ev.currentTarget.dataset;
    applyCripplingTrigger(actor, parseInt(ds.rating || "0"), ds.location || "");
  });

  // ── Борьба (стр. 12) — кнопка видна, пока активно conditions.grappling
  // (выставляется module/combat/grapple.mjs после попадания Приёмом «Захват»).
  on(root, ".grapple-btn", "click", () => showGrappleDialog(actor));

  // ── Стойки (стр. 15, wdbc-x1nz.2.66.11): «Раз в Ход… тест Awareness(WS)+20,
  // чтобы понять чужие стойки». Цель — выцеленный токен (game.user.targets).
  on(root, ".recognize-stance-btn", "click", () => rollRecognizeStance(actor));
  on(root, ".rig-steal-btn", "click", () => stealFromTarget(actor));

  // ── Экономика действий (стр. 12): ручная трата для действий без своей
  // кнопки в другом месте листа — Уклонение/Парирование уже тратят Реакцию
  // сами (module/combat/defense.mjs). Вне активного Encounter кнопки
  // остаются кликабельны, но ничего не списывают (spendActionPoints/
  // spendReaction сами проверяют game.combat?.started).
  on(root, ".ae-spend-btn", "click", async ev => {
    const kind = ev.currentTarget.dataset.aeSpend;
    if (kind === "ap") {
      const cost = parseInt(ev.currentTarget.dataset.aeCost) || 1;
      if (!await spendActionPoints(actor, cost)) ui.notifications.warn("⚠️ Не хватает ОД.");
    } else if (kind === "reaction") {
      if (!await spendReaction(actor)) ui.notifications.warn("⚠️ Не хватает Реакций.");
    } else if (kind === "strange") {
      // Странная Техника: хвост, мехадендриты, бонусный «Повалить» крюком/посохом — авто-траты у них нет, тратит игрок.
      if (!await spendReaction(actor, { strange: true })) ui.notifications.warn("⚠️ Не хватает Реакций.");
    }
  });
  on(root, ".ae-reset-btn", "click", () => resetActionEconomy(actor));
  on(root, ".delay-action-btn", "click", () => declareDelay(actor));

  // ── Длительное/Расширенное действие (стр. 12, wdbc-x1nz.2.27) ───────────
  on(root, ".sustained-begin-btn", "click", async ev => {
    const row   = ev.currentTarget.closest(".sustained-action-new");
    const label = row?.querySelector(".sustained-new-label")?.value?.trim();
    const kind  = row?.querySelector(".sustained-new-kind")?.value || "long";
    const threshold = parseInt(row?.querySelector(".sustained-new-threshold")?.value) || 1;
    if (!label) return ui.notifications.warn("⚠️ Название действия не может быть пустым.");
    const started = await beginSustainedAction(actor, { label, kind, threshold, physical: true });
    if (!started) ui.notifications.warn("⚠️ Не хватает ОД.");
    else if (row?.querySelector(".sustained-new-label")) row.querySelector(".sustained-new-label").value = "";
  });
  on(root, ".sustained-continue-btn", "click", async ev => {
    const key = ev.currentTarget.dataset.key;
    if (!key) return;
    if (!(await continueSustainedAction(actor, key, { physical: true })))
      ui.notifications.warn("⚠️ Не хватает ОД.");
  });
  on(root, ".sustained-checkpoint-btn", "click", ev => {
    const key = ev.currentTarget.dataset.key;
    if (key) passSustainedCheckpoint(actor, key);
  });
  on(root, ".sustained-interrupt-btn", "click", ev => {
    const key = ev.currentTarget.dataset.key;
    if (key) interruptSustained(actor, key);
  });
  on(root, ".sustained-action-row .extended-test-del-btn", "click", ev => {
    const key = ev.currentTarget.dataset.key;
    if (key) clearSustainedAction(actor, key);
  });

  // Отскок (стр. 12, wdbc-9wvm, п.7): непотраченное ОД повышает предел
  // Отскока в текущем Раунде на SPD м — тот же паттерн «−1 ОД за клик», что
  // у ae-spend-btn выше, только с побочным эффектом grantRecoilBonus вместо
  // простого списания.
  on(root, ".ae-recoil-bonus-btn", "click", async () => {
    if (!await spendActionPoints(actor, 1)) return ui.notifications.warn("⚠️ Не хватает ОД.");
    await grantRecoilBonus(actor, 1);
  });

  // Spirit Talk/Духовный Разговор (wdbc-q30d): цель — единственная наведённая
  // Техника, гейт сам проверяет бой/ОД/кулдаун сессии (combat/spirit-talk.mjs).
  on(root, ".spirit-talk-btn", "click", () => triggerSpiritTalk(actor));

  // Deadly Effectiveness/Смертоносная Эффективность (wdbc-1rno): игрок сам
  // подтверждает клик «убил после Финта в этом Раунде» — система только
  // считает «раз в Раунд» и +2 ОД (combat/deadly-effectiveness.mjs).
  on(root, ".deadly-effectiveness-btn", "click", async () => {
    if (!await triggerDeadlyEffectiveness(actor)) ui.notifications.warn("⚠️ Уже использовано в этом Раунде.");
  });

  // Bow to the Audience/Поклон Публике (wdbc-1rno): цели берутся из
  // game.user.targets (та же логика, что Bone Song, wdbc-sk8s) — гейт кнопки
  // сам проверяет их наличие и ОД.
  on(root, ".bow-to-audience-btn", "click", () => triggerBowToAudience(actor));

  // Спаситель (Талант «Рукопашных», combat/savior.mjs): Реакция → Давление против врага, когда рядом союзник и враг.
  on(root, ".savior-btn", "click", () => triggerSavior(actor));
  // Рисовка (Талант «Рукопашных», combat/show-off.mjs): Полудействие, один бросок WS против до F.b врагов в контакте.
  on(root, ".show-off-btn", "click", () => triggerShowOff(actor));
  // Сцепление Клинков: «Разойтись» снимает сцепление у обоих (combat/blade-binding.mjs).
  on(root, ".blade-release-btn", "click", () => releaseBinding(actor));

  // ── Движение (стр. 28-32): боевые типы + отдельные механики + марши ─────
  // Та же панель кнопок, что открывает Token HUD-кнопка «Движение»
  // (module/combat/movement-actions.mjs).
  const MOVE_ACTIONS = {
    halfmove: declareHalfMove, fullmove: declareFullMove,
    hipshooting: a => declareFullMove(a, { hipShooting: true }),
    charge: declareCharge,     run: declareRun,     halfstep: declareHalfStep,
    climb: showClimbDialog, jump: showJumpDialog, swim: showSwimDialog,
    fall: showFallDialog,   fly: showFlightDialog,
    "march-accelerated": a => showMarchDialog(a, "accelerated"),
    "march-run":         a => showMarchDialog(a, "run"),
    "march-forced":      a => showMarchDialog(a, "forced")
  };
  on(root, ".wh-move-btn", "click", ev => {
    const fn = MOVE_ACTIONS[ev.currentTarget.dataset.moveAction];
    if (fn) fn(actor);
  });
}
