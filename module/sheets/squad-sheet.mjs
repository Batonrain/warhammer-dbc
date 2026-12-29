// module/sheets/squad-sheet.mjs
// ════════════════════════════════════════════════════════════════════════
//  Лист Отряда — командная вертикаль (Лидер / Командир / Координатор),
//  Слаженность, Риск, Команды и Мораль. Оформление — как у листа персонажа.
//
//  Посты и участники назначаются перетаскиванием актора (или его токена)
//  на соответствующий слот листа.
// ════════════════════════════════════════════════════════════════════════

import { dominusDiscount, markDominusHalfActionUsed } from "../rules/frames.mjs";
import { noLordCommandBlock } from "../rules/no-lord-nor-servant.mjs";
import { SQUAD_LEAD_TYPES, SQUAD_MEMBER_TYPES, SQUAD_TYPE_LABEL,
         SQUAD_POSTS, SQUAD_POST_ORDER,
         RISK_LEVELS, COHESION_LIMIT, COHESION_START_CAP, COHESION_EVENTS,
         PRESENCE_BENEFITS, SHORT_COMMANDS, SHORT_COMMAND_LIMITS,
         DETAIL_COMMANDS, TACTICS_TALENTS, COMMAND_REFERENCE,
         MORALE_RULES, BROKEN_SQUAD_RULE,
         cohesionBonus, riskCap } from "../constants/squad.mjs";
import { commandReachFor, presenceNumber, moraleLostReach } from "../rules/command.mjs";
import { isCapabilityAvailable, markCapabilityUsed } from "../rules/cooldown.mjs";
import { tankCommanderFreeCommand } from "../combat/ace-operator.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { rollMoraleTest } from "../rules/morale-test.mjs";
import { GENERAL_COMMAND_KINDS, generalKindLabel, detailSpentOf } from "../rules/command-effects.mjs";
import { issueStamp, declareFocusFire, applyBraveryNow, grantTacticTalent, removeTacticGrants, TACTIC_TALENTS, packOf, squadChantOf,
         relaySquadWrite, applyPlagueShepherdTo } from "../combat/command-state.mjs";
import { hasPlagueShepherd, plagueShepherdFreeCommandActive } from "../rules/plague-shepherd.mjs";
import { hasActionEconomy, apCostForActionType, spendActionPoints, apSpendGate, spendReaction, canSpendReaction, isEncounterActive } from "../combat/action-economy.mjs";
import { voiceOfGodAvailable, applyVoiceOfGod } from "../combat/voice-of-god.mjs";
import { tempInfamyInfo, clearTempInfamy } from "../rules/temp-infamy.mjs";
import { _degWord, esc } from "../helpers/utils.mjs";
import { postTestCard, testCardHtml, rollStatLine, outcomeHtml } from "../helpers/test-card.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { isFeatureEnabled } from "../constants/features.mjs";
import { MINION_TIERS } from "../constants/minions.mjs";
import { whenEditable, onTab, onPortrait, openByUuid } from "./v2-helpers.mjs";
import { activateFactionFieldListeners } from "../apps/actor-factions.mjs";
import { WarhammerStructuralSheet } from "./structural-sheet.mjs";
import { resolveKindOutcome } from "../rules/kind-outcome.mjs";
import { cardFailUndo } from "../rules/fail-undo.mjs";
import { binaryDominionRisk } from "../rules/binary-dominion.mjs";
import { rancorRiskCapBonus, eloquenceRiskCapBonus, bravadoRiskLevel,
         camaraderieStartCohesion, dutyAboveAllBlocks,
         protegeFreeCommandActive, protegePenalty, protegeActivationPatch,
         frontlineCommanderMeleeFree, rallyAvailable,
         hasBringItDown, bringItDownAccuracyPenalty, bringItDownMaxStacks,
         BRING_IT_DOWN_PENALTY_PER_STACK, warChantSingAlongBonus,
         commandCapacity } from "../rules/leadership-talents.mjs";
import { backToBackGrantSectionHtml } from "../combat/fanatic-redirect.mjs";
import { hunterHindranceApplies, hunterHindranceReroll } from "../rules/master-of-executions.mjs";
import { testKindHtml, diceModeHtml, difficultyHtml, readDifficulty, critLineHtml,
         readTestKind, readDiceChoice, mergeReroll, wireTestKindLive,
         rollD100WithReroll } from "../rules/test-kind-widget.mjs";
import { resolveTest } from "../rules/resolve-test.mjs";
import { criticalOutcome, testOutcome } from "../rules/roll-outcome.mjs";

// ── Действия листа ───────────────────────────────────────────────────────────
// Как на листах Орды, техники и звёздной системы: ApplicationV2 зовёт обработчик
// [data-action] с this = лист и элементом-источником вторым аргументом. Обычные
// функции — чтобы карта действий сверялась с шаблоном тестом. Общая обвязка
// (whenEditable, onTab, filePicker) — в v2-helpers.mjs.

/** Поля отметки «кем и когда отдано» под префиксом shortCommand./detailCommand. */
const stampFields = (prefix, st) => ({
  [`${prefix}giverUuid`]: st.giverUuid, [`${prefix}combatId`]: st.combatId, [`${prefix}round`]: st.round
});

/** Выбор Таланта «Особой Тактики» (по выбору Командира). */
export async function pickTacticDialog() {
  const opts = TACTIC_TALENTS.map(t => `<option value="${t.key}">${esc(t.label)}</option>`).join("");
  return foundry.applications.api.DialogV2.prompt({
    window: { title: "Особая Тактика" },
    classes: ["warhammer-dbc", "wh-holo"],
    content: `<div class="wh-attack-form"><div class="atk-dlg-row"><label>Талант:</label><select id="sq-tactic">${opts}</select></div></div>`,
    ok: { label: "Выдать", callback: (event, button) => button.form.querySelector("#sq-tactic")?.value || "" }
  }).catch(() => null);
}

const memberIdOf = target => target.closest("[data-member-id]")?.dataset.memberId;

// ── Доступно всем, включая игрока без прав на отряд ──
// Открыть лист своего товарища, сойти с поста и выйти из отряда должен уметь и
// тот, кому сам отряд не принадлежит: права проверяются внутри обработчиков.

async function onPostClear(event, target) {
  const key = target.closest("[data-post-slot]")?.dataset.postSlot;
  if (!key) return;
  const posts = foundry.utils.deepClone(this.actor.system.posts || {});
  if (!this.actor.isOwner) {
    const occ = posts[key]?.uuid ? (await fromUuid(posts[key].uuid)) : null;
    if (!((occ?.actor ?? occ)?.isOwner)) return ui.notifications.warn("Снять с поста можно только своего персонажа.");
  }
  posts[key] = { uuid: "", name: "", img: "" };
  await this._persistSquad({ "system.posts": posts });
}

async function onMemberRemove(event, target) {
  const id = memberIdOf(target);
  const members = foundry.utils.deepClone(this.actor.system.members || []);
  const m = members.find(x => x.id === id);
  if (!m) return;
  if (!this.actor.isOwner) {
    const occ = m.uuid ? await fromUuid(m.uuid) : null;
    if (!((occ?.actor ?? occ)?.isOwner)) return ui.notifications.warn("Вывести из отряда можно только своего персонажа.");
  }
  await this._persistSquad({ "system.members": members.filter(x => x.id !== id) });
}

// ── Слаженность ──
// Shift/Ctrl удваивают шаг: обычное событие двигает на ±5, впечатляющее — на ±10.
const cohStep = event => (event.shiftKey || event.ctrlKey) ? 10 : 5;

function onCohUp(event)   { return this._changeCohesion(cohStep(event)); }
function onCohDown(event) { return this._changeCohesion(-cohStep(event)); }
function onCohEvent(event, target) {
  return this._changeCohesion(Number(target.dataset.delta) || 0, target.dataset.label);
}
function onCohMission() { return this._startMission(); }

// ── Команды ──
function onPresenceRoll() { return this._commandRoll("presence"); }
function onShortRoll()    { return this._commandRoll("short"); }
function onDetailRoll()   { return this._commandRoll("detail"); }
function onBriefingRoll() { return this._briefingRoll(); }
function onOrderRoll()    { return this._orderRoll(); }
function onHeroicRoll()   { return this._heroicRoll(); }
function onFeatRoll()     { return this._featRoll(); }
function onFocusFire()    { return declareFocusFire(); }
function onBriefingUse()  { return this._briefingUse(); }

/**
 * Voice of God/Глас Божий (wdbc-e728): «теряется в конце действия [Личной]
 * Команды» — по концу Короткой Команды сжигаем временный запас получателя,
 * если он до сих пор оттуда (source-метка, а не текущий system.shortCommand.key —
 * тот мог уже смениться на другой приказ до снятия). Чужой временный запас
 * (другой источник, например будущее «Пламя Душ») не трогаем.
 */
async function clearVoiceOfGodTemp(sheet) {
  const uuid = sheet.actor.system.shortCommand?.recipientUuid || "";
  const recipientDoc = uuid ? sheet._resolve(uuid) : null;
  const info = recipientDoc ? tempInfamyInfo(recipientDoc) : null;
  if (!info || info.source !== "Voice of God / Глас Божий") return;
  if (recipientDoc.isOwner) await clearTempInfamy(recipientDoc);
  else if (!await relaySquadWrite(sheet.actor, "voiceClear", { memberUuid: recipientDoc.uuid }, `Глас Божий — ${recipientDoc.name}`)) return;
  // Уведомление о сгорании запаса, а не карточка теста (ни броска, ни Порога)
  // — на общий сборщик helpers/test-card.mjs не переводится (wdbc-kuun).
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor: recipientDoc }),
    content: `<div class="wh-roll-result sq-chat">
      <div class="roll-header">${rollIcon("crown", "#ffd24d")}Глас Божий — ${esc(recipientDoc.name)}</div>
      <div class="roll-threshold">Личная Команда завершена — неиспользованное временное Очко Бесчестия сгорает.</div>
    </div>`
  }, game.settings.get("core", "rollMode")));
}

function onPresenceOff() { return this.actor.update({ "system.presence.active": false }); }
async function onShortOff() {
  await clearVoiceOfGodTemp(this);
  return this.actor.update({ "system.shortCommand.active": false });
}
function onDetailOff()   {
  return this.actor.update({ "system.detailCommand.active": false, "system.detailCommand.picks": [] });
}
function onDetailPick(event, target) { return this._toggleDetailPick(target.dataset.key); }

// ── Мораль ──
function onMemberMorale(event, target) { return this._memberTest(memberIdOf(target), "morale"); }
function onMemberBroken(event, target) { return this._memberTest(memberIdOf(target), "broken"); }
function onMemberFlag(event, target)   { return this._toggleMoraleFlag(memberIdOf(target)); }
function onMoraleReset()               { return this._resetMoraleFlags(); }

export class WarhammerSquadSheet extends WarhammerStructuralSheet {

  static DEFAULT_OPTIONS = {
    // squad-sheet-form — на самой форме листа: CSS цепляется за
    // «.warhammer-dbc.squad-sheet-form», а у V1 этот класс нёс <form> в шаблоне.
    classes: ["warhammer-dbc", "sheet", "actor", "squad-sheet", "wh-holo", "squad-sheet-form", "wh-slate", "cog-frame"],
    position: { width: 1000, height: 820 },
    window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: {
      tab: onTab,
      // Без whenEditable: игрок-не-владелец должен уметь открыть лист товарища,
      // снять с поста и вывести из отряда СВОЕГО персонажа.
      open:         openByUuid,
      postClear:    onPostClear,
      memberRemove: onMemberRemove,
      cohUp:        whenEditable(onCohUp),
      cohDown:      whenEditable(onCohDown),
      cohEvent:     whenEditable(onCohEvent),
      cohMission:   whenEditable(onCohMission),
      portrait:     whenEditable(onPortrait),
      presenceRoll: whenEditable(onPresenceRoll),
      presenceOff:  whenEditable(onPresenceOff),
      shortRoll:    whenEditable(onShortRoll),
      shortOff:     whenEditable(onShortOff),
      detailRoll:   whenEditable(onDetailRoll),
      detailOff:    whenEditable(onDetailOff),
      detailPick:   whenEditable(onDetailPick),
      briefingRoll: whenEditable(onBriefingRoll),
      orderRoll:    whenEditable(onOrderRoll),
      heroicRoll:   whenEditable(onHeroicRoll),
      featRoll:     whenEditable(onFeatRoll),
      focusFire:    whenEditable(onFocusFire),
      briefingUse:  whenEditable(onBriefingUse),
      memberMorale: whenEditable(onMemberMorale),
      memberBroken: whenEditable(onMemberBroken),
      memberFlag:   whenEditable(onMemberFlag),
      moraleReset:  whenEditable(onMoraleReset)
    }
  };

  static PARTS = {
    body: { template: "systems/warhammer-dbc/templates/actor/squad-sheet.hbs", root: true, scrollable: [".sheet-body", ".b-rail"] }
  };

  static TABS = {
    primary: {
      initial: "roster",
      tabs: [
        { id: "roster",    label: "ОТРЯД" },
        { id: "commands",  label: "КОМАНДЫ" },
        { id: "morale",    label: "МОРАЛЬ" },
        { id: "reference", label: "СПРАВОЧНИК" },
        { id: "notes",     label: "ЗАПИСИ" }
      ]
    }
  };

  // ── Чтение связанных акторов ──────────────────────────────────────────────

  /** Разворачивает uuid в актора (токен → его актор). Недоступный — null. */
  _resolve(uuid) {
    if (!uuid) return null;
    try { const d = fromUuidSync(uuid); return d?.actor ?? d ?? null; }
    catch (e) { return null; }
  }

  /** Карточка занятого поста: имя, портрет, ключевые для командования цифры. */
  _postData(key) {
    const meta = SQUAD_POSTS[key];
    const raw  = this.actor.system.posts?.[key] || {};
    const doc  = this._resolve(raw.uuid);
    const sys  = doc?.system || {};
    const fel  = sys.characteristics?.fel?.total ?? null;
    const felB = sys.characteristics?.fel?.bonus ?? 0;
    return {
      key, label: meta.label, icon: meta.icon, hint: meta.hint,
      uuid: raw.uuid || "",
      filled: !!raw.uuid,
      missing: !!raw.uuid && !doc,
      name: doc?.name || raw.name || (raw.uuid ? "(недоступен)" : ""),
      img:  doc?.img  || raw.img  || "icons/svg/mystery-man.svg",
      fel, felBonus: felB,
      wp:      sys.characteristics?.wp?.total ?? null,
      int:     sys.characteristics?.int?.total ?? null,
      // I.b — настоящий бонус Характеристики (со Сверхъестественной I), а не
      // десятки её значения: на нём стоит сила Брифинга.
      intBonus: sys.characteristics?.int?.bonus
        ?? (sys.characteristics?.int?.total != null ? Math.floor(sys.characteristics.int.total / 10) : null),
      command: sys.skills?.command?.total ?? null,
      logic:   sys.skills?.logic?.total ?? null,
      // Command может воздействовать одновременно на F.b × 2 подчинённых
      // (F.b × 20 с Air of Authority) — тот же хелпер, что считает узел
      // командования в combat/command-state.mjs.
      capacity: commandCapacity(doc, "fel"),
      // Снятый шлем силовой брони поднимает уровень Риска командующего.
      helmetOff: !!doc?.system?.helmetlessActive && isFeatureEnabled("helmetless")
    };
  }

  /** Строка участника: портрет, тип, показатели, отметка потери Командования. */
  _memberData(m) {
    const doc  = this._resolve(m.uuid);
    const sys  = doc?.system || {};
    const type = doc?.type || m.type || "character";
    const isHorde   = type === "horde";
    const isVehicle = type === "vehicle";
    // Орда Миньонов (minionTier === "horde") живёт Магнитудой, а не Ранами,
    // как и обычная Орда — но поле хранится в system.magnitude.max, а не
    // .start (minion.mjs), потому считаем её отдельно от SQUAD_TYPE_LABEL.
    const isMinionHorde = type === "minion" && !!MINION_TIERS[sys.minionTier]?.isHorde;
    return {
      id: m.id, uuid: m.uuid || "",
      name: doc?.name || m.name || "(недоступен)",
      img:  doc?.img  || m.img  || "icons/svg/mystery-man.svg",
      type, typeLabel: SQUAD_TYPE_LABEL[type] || type,
      missing: !doc,
      note: m.note || "",
      moraleLost: !!m.moraleLost,
      isHorde, isVehicle,
      // W — тест Морали и Сломленного Отряда; P.b — лимит «нескольких командиров».
      wp:  sys.characteristics?.wp?.total ?? null,
      perBonus: sys.characteristics?.per?.bonus ?? null,
      // Сколько командиров он способен слушать одновременно: ½ P.b (окр.▼).
      multiCap: sys.characteristics?.per?.bonus != null
        ? Math.floor(sys.characteristics.per.bonus / 2) : null,
      // Живучесть по типу актора — чтобы отряд читался с одного взгляда.
      hp: isHorde       ? `Магн. ${sys.magnitude?.value ?? 0}/${sys.magnitude?.start ?? 0}`
        : isMinionHorde ? `Магн. ${sys.magnitude?.value ?? 0}/${sys.magnitude?.max ?? 0}`
        : isVehicle     ? `Стр. ${sys.structure?.value ?? 0}/${sys.structure?.max ?? 0}`
        : (sys.wounds ? `Раны ${sys.wounds.value ?? 0}/${sys.wounds.max ?? 0}` : ""),
      // Что до него вообще доходит от Командования: Орде — лишь эффекты 1 и 3
      // Присутствия. Правило общее с панелью «Под моим Присутствием»
      // (rules/command.mjs), чтобы Орда читалась одинаково на обоих путях.
      // Сам документ бойца (wdbc-x1nz.2.90): без него Оглохший или
      // потерявший сознание боец Отряда получал Команды и Присутствие.
      reach: commandReachFor(type, this.actor.system.presence?.benefit || "", doc,
        { moraleLost: !!m.moraleLost })
    };
  }

  async _prepareContext(options) {
    // submitOnChange перерисовывает весь лист на КАЖДОЕ изменение поля (Риск,
    // Слаженность, отметки Детальной Команды и т.п.). Активная вкладка обязана
    // пережить этот цикл: единственный надёжный момент её прочитать — здесь,
    // до того как _prepareContext построит новый context.tab, а this.element
    // ещё хранит СТАРЫЙ DOM с верной .active-меткой (changeTab выставляет её
    // по клику и нигде больше не трогает). Если это разошлось с this.tabGroups
    // (нашли живьём: лист откатывался на «ОТРЯД» вместо вкладки игрока), берём
    // за истину то, что фактически было на экране, а не внутреннее состояние.
    const liveTab = this.element
      ?.querySelector('.b-nav[data-group="primary"] .b-item.active')?.dataset.tab;
    if (liveTab && this.tabGroups) this.tabGroups.primary = liveTab;

    const context = await super._prepareContext(options);
    const sys = this.actor.system;
    // ── Заметки: prose-mirror с переключаемым режимом (как у Journal Entries).
    context.notesEnriched   = await this._enrich(sys.notes);
    context.gmNotesEnriched = await this._enrich(sys.gmNotes);

    // ── Командная вертикаль ──
    context.posts     = SQUAD_POST_ORDER.map(k => this._postData(k));
    const leader      = context.posts.find(p => p.key === "leader");
    const commander   = context.posts.find(p => p.key === "commander");
    const coordinator = context.posts.find(p => p.key === "coordinator");
    context.leader = leader; context.commander = commander; context.coordinator = coordinator;

    // Кто фактически раздаёт Команды: Командир, иначе Лидер.
    context.activeCommander = commander.filled ? commander : (leader.filled ? leader : null);
    // Делегирование: Командир пользуется авторитетом Лидера — провал Морали
    // Лидера тогда бьёт и по Командам Командира.
    context.delegated = !!sys.delegated && leader.filled && commander.filled;

    // Максимум подчинённых под одновременным Командованием — F.b × 2.
    const cap = context.activeCommander?.capacity ?? 0;
    context.capacity     = cap;
    context.capacityOver = cap > 0 && (sys.members?.length || 0) > cap;

    // ── Участники ──
    context.members = (Array.isArray(sys.members) ? sys.members : []).map(m => this._memberData(m));
    context.memberCount = context.members.length;

    // ── Слаженность и Риск ──
    context.cohesionLimit    = COHESION_LIMIT;
    context.cohesionStartCap = COHESION_START_CAP;
    context.cohesionEvents   = COHESION_EVENTS.map((e, i) => ({ ...e, idx: i, sign: e.delta > 0 ? "up" : "down" }));
    context.effRisk = this._effectiveRisk();
    context.riskLevels = RISK_LEVELS.map(r => ({
      ...r, capLabel: r.max == null ? "без предела" : String(r.max),
      selected: r.level === sys.risk
    }));

    // ── Команды ──
    // Чумной Пастырь (wdbc-w8ws), вторая часть: Командир и ВСЕ подчинённые,
    // до которых Команды вообще доходят (не Орда — commandReachFor), заражены
    // болезнью → Короткая Команда свободным действием, Детальная — полудействием.
    // Справочно, как «Подвиг»/«Героический Конец» (COMMAND_REFERENCE) — в
    // системе нет цифрового трекера ОД на Команды, лист не блокирует и не
    // списывает, только подсказывает.
    context.plagueShepherdFreeCommand = plagueShepherdFreeCommandActive(
      this._resolve(context.activeCommander?.uuid), this._commandReachableMemberDocs()
    );
    // Экономика действий (wdbc-w8ws): Короткая/Детальная Команда СПИСЫВАЮТ ОД
    // отдающего по-настоящему (module/combat/action-economy.mjs) — гейт кнопки
    // виден заранее для того, кто раздаёт СЕЙЧАС (Командир/Лидер); диалог
    // позволяет сменить отдающего на Координатора, тогда стоимость и
    // Пастырь-скидка на реальном исполнении (_executeCommand) пересчитаются
    // под ФАКТИЧЕСКИ выбранного, а не под этот предварительный превью.
    const previewCommander = this._resolve(context.activeCommander?.uuid);
    // Команда отдаётся голосом — не Физическое действие: Беспомощный командир
    // (связанный, но в сознании) по-прежнему командует («Статусы»,
    // wdbc-x1nz.2.88). Оглушение/Без сознания запрещают и её — это Действие.
    // Доп. полудействие Фрейма Доминус снимает 1 ОД с цены Команды (rules/frames.mjs).
    context.shortApGate  = apSpendGate(previewCommander, dominusDiscount(previewCommander, this._commandApCost("short",  previewCommander).cost).cost, { physical: false });
    context.detailApGate = apSpendGate(previewCommander, dominusDiscount(previewCommander, this._commandApCost("detail", previewCommander).cost).cost, { physical: false });

    const shortKey = sys.shortCommand?.key || "inspire";
    const shortDef = SHORT_COMMANDS.find(c => c.key === shortKey) || SHORT_COMMANDS[0];
    const shortSux = Number(sys.shortCommand?.successes) || 0;
    context.presenceBenefits = PRESENCE_BENEFITS.map(b => ({ ...b, selected: b.key === (sys.presence?.benefit || "extreme") }));
    context.presenceActive   = !!sys.presence?.active;
    // Стая Йигори (Сознание Стаи): все три эффекта Присутствия всегда, даже
    // без Командира — combat/command-state.mjs::packOf.
    context.pack             = packOf(this.actor);
    // «Тройка» — Концентрация огня (эффект 2) при активном Присутствии; у стаи — всегда.
    // Боевая Песнь поющего Командира/Лидера раздаёт те же три эффекта (чип «Песня»).
    context.chant            = squadChantOf(this.actor);
    context.focusActive      = (context.presenceActive && sys.presence?.benefit === "focus") || !!context.pack || !!context.chant;
    // Координатор не раздаёт Командное Присутствие — предупреждаем, если он один.
    context.presenceBlocked  = !commander.filled && !leader.filled && coordinator.filled;

    context.shortCommands = SHORT_COMMANDS.map(c => ({
      ...c, selected: c.key === shortKey,
      bonus: shortSux > 0 ? shortSux * c.mult : 0
    }));
    context.shortActive   = !!sys.shortCommand?.active;
    context.shortSux      = shortSux;
    context.shortBonus    = shortSux * shortDef.mult;
    context.shortLabel    = shortDef.label;
    context.shortNote     = sys.shortCommand?.note || "";
    context.shortLimits   = SHORT_COMMAND_LIMITS;
    // Получатель «Личной Команды» — структурная ссылка (wdbc-sk8s, Voice of
    // God/Глас Божий: «получатель тоже получает Очко Бесчестия»), не только
    // текст в note. Список — те же подчинённые, что и роспись Слаженности.
    context.showPersonalRecipient = shortKey === "personal";
    // Вид тестов Общей Команды — бонус сам доезжает до бросков этого вида.
    context.showGeneralKind = shortKey === "general";
    context.generalKindOptions = GENERAL_COMMAND_KINDS.map(k => ({
      ...k, selected: k.key === (sys.shortCommand?.testKind || "attack") }));
    context.personalRecipientUuid = sys.shortCommand?.recipientUuid || "";
    context.personalRecipientOptions = context.members.map(m => ({
      uuid: m.uuid, name: m.name, selected: m.uuid === context.personalRecipientUuid
    }));

    const detailSux   = Number(sys.detailCommand?.successes) || 0;
    const detailPicks = (Array.isArray(sys.detailCommand?.picks) ? sys.detailCommand.picks : []).filter(k => typeof k === "string");
    const detailSpent = detailSpentOf({ ...sys.detailCommand, picks: detailPicks }, DETAIL_COMMANDS);
    const tacticKey   = sys.detailCommand?.tactic || "";
    context.detailCommands = DETAIL_COMMANDS.map(c => ({
      ...c,
      picked: detailPicks.includes(c.key),
      // Купить можно, если хватает нерастраченных Успехов.
      affordable: detailPicks.includes(c.key) || (detailSux - detailSpent) >= c.cost,
      // «Сплочение» работает только если Слаженность просела ниже стартовой.
      disabled: c.key === "rally" && !context.derived.belowStart,
      // Вложено в «Прикрытие» и выбранный Талант «Особой Тактики» — подпись на листе.
      extra: c.key === "cover" && detailPicks.includes("cover")
        ? `вложено ${Math.max(3, Number(sys.detailCommand?.coverSuccesses) || 0)} → Избегание +${Math.max(3, Number(sys.detailCommand?.coverSuccesses) || 0) * 3}`
        : (c.key === "tactics" && tacticKey ? (TACTIC_TALENTS.find(t => t.key === tacticKey)?.label || "") : "")
    }));
    context.detailActive = !!sys.detailCommand?.active;
    context.detailSux    = detailSux;
    context.detailSpent  = detailSpent;
    context.detailLeft   = Math.max(0, detailSux - detailSpent);
    context.tacticsTalents = TACTICS_TALENTS;

    // Брифинг: Успехи расходуются по одному Ходу в следующем бою.
    const briefSux = Number(sys.briefing?.successes) || 0;
    context.briefingSux = briefSux;
    // Каждый Ход из Брифинга даёт Короткую Команду с ½ I.b (окр.▼) Успехов.
    context.briefingPower = context.activeCommander?.intBonus != null
      ? Math.floor(context.activeCommander.intBonus / 2) : null;

    // ── Справочные блоки ──
    context.commandReference = COMMAND_REFERENCE;
    context.moraleRules      = MORALE_RULES;
    context.brokenSquadRule  = BROKEN_SQUAD_RULE;

    // Подсказки для дропа.
    context.leadTypesLabel   = SQUAD_LEAD_TYPES.map(t => SQUAD_TYPE_LABEL[t]).join(", ");
    context.memberTypesLabel = SQUAD_MEMBER_TYPES.map(t => SQUAD_TYPE_LABEL[t]).join(", ");

    return context;
  }

  /** Лампы корпуса: жёлтая — Слаженность на исходе, красная — исчерпана. */
  _slateLeds() {
    const band = this.actor.system.derived?.cohesionBand;
    return { amber: band === "strained", red: band === "spent" };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const el = this.element;
    if (!el) return;

    // Поле «Фракция» в шапке — общее для всех листов.
    activateFactionFieldListeners(el, this.actor);

    // Дроп привязываем всегда, а не только на редактируемом листе: игрок без
    // прав на отряд приводит в него своего персонажа, запись идёт через ГМа.
    this._bindManualDragDrop(el, "squad");

    if (!this.isEditable) return;

    // Подсветка слота при наведении перетаскиваемого актора.
    el.querySelectorAll("[data-post-slot], .sq-member-dropzone").forEach(slot => {
      slot.addEventListener("dragover", ev => { ev.preventDefault(); slot.classList.add("sq-drop-hover"); });
      slot.addEventListener("dragleave", () => slot.classList.remove("sq-drop-hover"));
      slot.addEventListener("drop",      () => slot.classList.remove("sq-drop-hover"));
    });

    // Поле Слаженности в шапке — без name (иначе дубль имени в форме), пишем вручную.
    el.querySelectorAll(".sq-coh-live").forEach(f => f.addEventListener("change", ev => {
      const v = Math.max(-COHESION_LIMIT, Math.min(COHESION_LIMIT, parseInt(ev.currentTarget.value) || 0));
      this.actor.update({ "system.cohesion.value": v });
    }));

    // Заметка участника — сохраняем по потере фокуса.
    el.querySelectorAll(".sq-member-note").forEach(f => f.addEventListener("change", ev => {
      const id = memberIdOf(ev.currentTarget);
      const members = foundry.utils.deepClone(this.actor.system.members || []);
      const m = members.find(x => x.id === id); if (!m) return;
      m.note = ev.currentTarget.value;
      this.actor.update({ "system.members": members });
    }));
  }

  // ── Перетаскивание акторов на посты и в состав ────────────────────────────

  // Дроп разрешён всем: игрок без прав на отряд может привести в него своего
  // персонажа. Права проверяются в самих обработчиках.
  _canDragDrop(_selector) { return true; }

  async _onDrop(event) { return this._dispatchActorOrItemDrop(event); }

  /** Отряд — не носитель снаряжения: предметы кладут на его участников. */
  async _onDropItem(_event, _data) {
    ui.notifications.warn("Отряд не хранит предметы — перетащите их на лист участника отряда.");
    return false;
  }

  /**
   * Запись состава. Владелец отряда пишет напрямую; игрок, приводящий своего
   * персонажа в чужой отряд, — запросом к активному ГМу по сокету.
   */
  async _persistSquad(update) {
    return this._persistOrRelay(update, {
      action: "squadRoster",
      squadUuid: this.actor.uuid,
      posts:   update["system.posts"]   ?? foundry.utils.deepClone(this.actor.system.posts   || {}),
      members: update["system.members"] ?? foundry.utils.deepClone(this.actor.system.members || [])
    }, "Нужен активный МИ на сессии, чтобы войти в чужой отряд.");
  }

  async _onDropActor(event, data) {
    const resolved = await this._resolveDroppedActor(data);
    if (!resolved) return false;
    const { uuid, actor } = resolved;

    // Игрок без прав на отряд может приводить только своего персонажа.
    if (!this.actor.isOwner && !actor.isOwner) {
      ui.notifications.warn("В чужой отряд можно привести только своего персонажа.");
      return false;
    }

    // Куда бросили: на конкретный пост или в состав.
    const postEl = event.target?.closest?.("[data-post-slot]");
    const post   = postEl?.dataset.postSlot || null;

    if (post) return this._assignPost(post, uuid, actor);
    return this._addMember(uuid, actor);
  }

  /** Назначение на пост Лидера / Командира / Координатора. */
  async _assignPost(key, uuid, actor) {
    if (!SQUAD_POSTS[key]) return false;
    if (!SQUAD_LEAD_TYPES.includes(actor.type)) {
      ui.notifications.warn(
        `${SQUAD_POSTS[key].label}ом может быть только: ${SQUAD_LEAD_TYPES.map(t => SQUAD_TYPE_LABEL[t]).join(", ")}. ` +
        `«${actor.name}» — ${SQUAD_TYPE_LABEL[actor.type] || actor.type}.`);
      return false;
    }
    const posts = foundry.utils.deepClone(this.actor.system.posts || {});
    // Один персонаж не может занимать два поста сразу — снимаем с прежнего.
    for (const k of SQUAD_POST_ORDER) {
      if (k !== key && posts[k]?.uuid === uuid) posts[k] = { uuid: "", name: "", img: "" };
    }
    posts[key] = { uuid, name: actor.name, img: actor.img };
    const ok = await this._persistSquad({ "system.posts": posts });
    if (ok) ui.notifications.info(`${actor.name} — ${SQUAD_POSTS[key].label} отряда «${this.actor.name}».`);
    return ok;
  }

  /** Добавление участника в состав. */
  async _addMember(uuid, actor) {
    if (!SQUAD_MEMBER_TYPES.includes(actor.type)) {
      ui.notifications.warn(
        `Участником отряда может быть только: ${SQUAD_MEMBER_TYPES.map(t => SQUAD_TYPE_LABEL[t]).join(", ")}. ` +
        `«${actor.name}» — ${SQUAD_TYPE_LABEL[actor.type] || actor.type}.`);
      return false;
    }
    const members = foundry.utils.deepClone(this.actor.system.members || []);
    if (members.some(m => m.uuid === uuid)) {
      ui.notifications.info(`${actor.name} уже в составе отряда.`);
      return false;
    }
    members.push({
      id: foundry.utils.randomID(), uuid,
      name: actor.name, img: actor.img, type: actor.type,
      note: "", moraleLost: false
    });
    const ok = await this._persistSquad({ "system.members": members });
    if (ok) ui.notifications.info(`${actor.name} вошёл в отряд «${this.actor.name}».`);
    return ok;
  }

  // ── Слаженность ───────────────────────────────────────────────────────────

  /**
   * Изменение текущей Слаженности с записью события в чат.
   *
   * Duty Above All/Долг Превыше Всего (rules/leadership-talents.mjs): у
   * Лидера с этим Талантом пресет «Конфликт между членами отряда» молчит —
   * произвольный шаг кнопками ±5/±10 и остальные пресеты действуют как раньше.
   */
  async _changeCohesion(delta, label = "") {
    if (!delta) return;
    const leaderDoc = this._resolve(this._postData("leader").uuid);
    if (dutyAboveAllBlocks(delta, label, leaderDoc)) return;
    // Rally/Сплотить (rules/leadership-talents.mjs): падение Слаженности у
    // Лидера с Риском 3+ — за Реакцию Command(W)+0, при успехе потеря отменяется.
    if (delta < 0 && rallyAvailable(leaderDoc, this.actor.system.risk)
        && await this._rallyAttempt(leaderDoc, delta, label)) return;
    const coh = this.actor.system.cohesion || {};
    const before = Number(coh.value) || 0;
    const after  = Math.max(-COHESION_LIMIT, Math.min(COHESION_LIMIT, before + delta));
    if (after === before) return;
    await this.actor.update({ "system.cohesion.value": after });

    const up = after > before;
    // Запись события Слаженности — уведомление, не карточка теста (броска нет):
    // на общий сборщик не переводится (wdbc-kuun).
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result sq-chat">
        <div class="roll-header">${rollIcon("crown", up ? "#4dffa6" : "#ff8a8a")}Слаженность — ${esc(this.actor.name)}</div>
        ${label ? `<div class="roll-threshold">${esc(label)}</div>` : ""}
        <div class="roll-outcome"><span class="${up ? "roll-success" : "roll-failure"}">
          ${before >= 0 ? "+" : ""}${before} → ${after >= 0 ? "+" : ""}${after} (${delta > 0 ? "+" : ""}${delta})
        </span></div>
      </div>`
    });
  }

  /**
   * Rally/Сплотить (rules/leadership-talents.mjs::rallyAvailable уже
   * проверил условие): подтверждение, Реакция Лидера, Command(W)+0 — при
   * успехе возвращает true (отмена потери), при провале/отказе/нехватке
   * Реакции — false (потеря применяется как обычно).
   */
  async _rallyAttempt(leaderDoc, delta, label) {
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Rally / Сплотить" },
      content: `<p>Слаженность отряда падает${label ? ` (${esc(label)})` : ""} на ${Math.abs(delta)} —`
        + ` Лидер (${esc(leaderDoc?.name || "?")}) может за Реакцию пройти Command(W)+0, чтобы отменить потерю. Попробовать?</p>`
    });
    if (!ok || !leaderDoc) return false;
    if (leaderDoc.isOwner) {
      if (!await spendReaction(leaderDoc, { physical: false })) return false;
    } else {
      // Лидером владеет другой игрок — Реакцию списывает ГМ (QA 27.12); без ГМа — строка в чат, потеря как обычно.
      if (!canSpendReaction(leaderDoc, { physical: false })) {
        ui.notifications.warn(`${leaderDoc.name}: нет Реакции на Сплотить.`);
        return false;
      }
      if (!await relaySquadWrite(this.actor, "rally", { memberUuid: leaderDoc.uuid }, `Сплотить — Реакция ${leaderDoc.name}`)) return false;
    }

    const base = Number(leaderDoc.system?.characteristics?.wp?.total) || 0;
    const ruleMods = collectTestMods(leaderDoc, { kind: "skill", skill: "command", char: "wp" });
    const threshold = base + ruleMods.total;
    // Целеустремлённый Охотник: Command — с Помехой (Sahara task-fef6).
    const { rv, rerollNote } = await rollD100WithReroll(hunterHindranceReroll(leaderDoc, "command"));
    const success = testOutcome(rv, Math.max(0, threshold)).success;
    await postTestCard(leaderDoc, {
      icon: rollIcon("crown", success ? "#4dffa6" : "#ff8a8a"),
      title: `Rally / Сплотить → ${esc(this.actor.name)}`,
      threshold: rollStatLine({ label: "Command(W)", base, parts: ruleMods.parts, threshold, rv, rerollNote }),
      outcome: outcomeHtml(success,
        success ? "Успех — Слаженность не теряется." : "Провал — Слаженность теряется как обычно.")
    });
    return success;
  }

  /**
   * Начало миссии: текущая и стартовая Слаженность приравниваются базовой.
   *
   * Camaraderie/Дружество (rules/leadership-talents.mjs): у Лидера с этим
   * Талантом не ниже +20, даже если базовая меньше — поднимает, не прибавляет.
   */
  async _startMission() {
    const base  = Number(this.actor.system.cohesion?.base) || 0;
    const start = camaraderieStartCohesion(base, this._resolve(this._postData("leader").uuid));
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Начало миссии" },
      content: `<p>Сбросить Слаженность отряда к ${start !== base ? "" : "базовой "}(<b>${start >= 0 ? "+" : ""}${start}</b>)${start !== base ? " — Дружество поднимает базовую с " + (base >= 0 ? "+" : "") + base : ""} и снять отметки потери Командования?</p>`
    });
    if (!ok) return;
    await clearVoiceOfGodTemp(this);
    const members = foundry.utils.deepClone(this.actor.system.members || []);
    members.forEach(m => { m.moraleLost = false; });
    await this.actor.update({
      "system.cohesion.start": start,
      "system.cohesion.value": start,
      "system.members": members,
      "system.presence.active": false,
      "system.shortCommand.active": false,
      "system.detailCommand.active": false,
      "system.detailCommand.picks": [],
      "system.detailCommand.successes": 0,
      "system.shortCommand.successes": 0
    });
  }

  // ── Команды ───────────────────────────────────────────────────────────────

  /**
   * Выделенный на сцене токен в момент броска Команды — тот же приём, что
   * Тест Страха (sheets/tabs/disorders.mjs::openFearDialog): книга не
   * привязывает Команду к конкретному токену жёстко, но если цель выделена —
   * cross-actor правила (Rancor/Злопамятность) её читают. Без выделенной
   * цели — null, ведёт себя как раньше.
   */
  _commandTargetActor() {
    return [...(game.user?.targets ?? [])][0]?.actor ?? null;
  }

  /**
   * Уровень Риска с учётом снятого шлема командующего: книга даёт +1, если
   * немодифицированный Риск равен 2+. Выше 5 не поднимается.
   *
   * Bravado/Бравада (rules/leadership-talents.mjs): отдающий считает СВОЙ
   * уровень на 1 выше (если он не 1) ДО подстановки в риск-таблицу — отсюда
   * возможен скачок потолка больше чем на 1, таблица RISK_LEVELS нелинейна.
   * Rancor/Злопамятность: +1 к максимуму Успехов, когда выделенная цель —
   * Ненавистная отдающему. Eloquence/Красноречие: +1, когда Linguistics
   * отдающего на +30. Оба — только если потолок уже есть (cap !== null).
   */
  _effectiveRisk(postKey = null) {
    const base = Math.max(1, Math.min(5, Number(this.actor.system.risk) || 1));
    const post = postKey ? this._postData(postKey) : null;
    // Без указания поста смотрим на того, кто фактически командует.
    const who = post || (this._postData("commander").filled ? this._postData("commander")
                                                            : this._postData("leader"));
    const whoDoc = this._resolve(who?.uuid);
    const bonus = (who?.helmetOff && base >= 2) ? 1 : 0;
    // Binary Dominion / Бинарное Владычество (Sahara 3-cc96 п.1): сервиторы и
    // роботы — Риск ровно 3, Скитарии — не ниже 3 (rules/binary-dominion.mjs).
    // Считаем по участникам, до которых Команды вообще доходят.
    const value = binaryDominionRisk(whoDoc,
      bravadoRiskLevel(Math.min(5, base + bonus), whoDoc), this._commandReachableMemberDocs());
    const cap = riskCap(value);
    const ctx = { kind: "skill", skill: "command", targetActor: this._commandTargetActor() };
    const capBonus = cap == null ? 0 : rancorRiskCapBonus(whoDoc, ctx) + eloquenceRiskCapBonus(whoDoc);
    return { base, bonus, value, cap: cap == null ? null : cap + capBonus, who: who?.name || "" };
  }

  /**
   * Модификаторы реестра правил на тест Командования конкретного отдающего
   * (Command — социальный навык: сюда доезжают Усталость, «−30 на устные
   * социальные тесты» Оглохшего, Черты на само Командование, Rancor).
   * Недоступный пост — без модификаторов.
   */
  _commandRuleMods(uuid) {
    const doc = this._resolve(uuid);
    if (!doc) return { total: 0, parts: [] };
    try {
      return collectTestMods(doc,
        { kind: "skill", skill: "command", char: "fel", targetActor: this._commandTargetActor() });
    } catch (e) {
      console.warn("Warhammer DBC | модификаторы Команды:", e);
      return { total: 0, parts: [] };
    }
  }

  /** Посты, способные отдавать Команды (для выбора в диалоге). */
  _availableRollers() {
    return SQUAD_POST_ORDER.map(k => this._postData(k)).filter(p => p.filled && !p.missing);
  }

  /**
   * Диалог и бросок Команды.
   *
   * Авто-встречный чекбокс/делегирование (wdbc-j814/wdbc-uez7, rules/
   * delegate-test.mjs) сюда сознательно НЕ перенесены (wdbc-qc6d): «Отдаёт»
   * (#sq-roller) уже сам выбирает, чьим Command пользоваться, внутри ЭТОГО же
   * диалога — постороннего «соперника» с симметричным Навыком/Характеристикой
   * тест не знает, авто-резолв через skillTotal/characteristics опоненту
   * тут считать нечего.
   * @param {"presence"|"short"|"detail"} kind — что именно отдаётся.
   */
  async _commandRoll(kind) {
    const rollers = this._availableRollers();
    if (!rollers.length)
      return ui.notifications.warn("Сначала назначьте Лидера, Командира или Координатора — перетащите актора на слот поста.");

    // Командное Присутствие Координатор не раздаёт вовсе.
    const pool = kind === "presence" ? rollers.filter(r => r.key !== "coordinator") : rollers;
    if (!pool.length)
      return ui.notifications.warn("Координатор не раздаёт Командное Присутствие — нужен Командир или Лидер.");

    const sys = this.actor.system;
    const coh = Number(sys.derived?.cohesion) || 0;
    const title = { presence: "Командное Присутствие", short: "Короткая Команда", detail: "Детальная Команда" }[kind];

    // Модификаторы правил у каждого возможного отдающего свои (Усталость,
    // «−30 на устные социальные тесты» Оглохшего…) — в превью Порога тоже.
    const ruleTotalOf = p => this._commandRuleMods(p.uuid).total;
    const rollerOpts = pool.map((p, i) =>
      `<option value="${p.key}" ${i === 0 ? "selected" : ""} data-base="${p.command ?? -20}" data-rule="${ruleTotalOf(p)}" data-coord="${p.key === "coordinator" ? 1 : 0}" data-hunter="${hunterHindranceApplies(this._resolve(p.uuid), "command") ? 1 : 0}">
        ${p.label}: ${esc(p.name)} — Command ${p.command ?? "—"}
      </option>`).join("");

    const shortOpts = SHORT_COMMANDS.map(c =>
      `<option value="${c.key}" ${c.key === (sys.shortCommand?.key || "inspire") ? "selected" : ""}>${c.label} (Успехи×${c.mult})</option>`).join("");
    // Вид тестов Общей Команды — «по выбору Командира» при отдаче; бонус
    // потом сам доезжает до бросков подчинённых этого вида (command-effects).
    const generalOpts = GENERAL_COMMAND_KINDS.map(k =>
      `<option value="${k.key}" ${k.key === (sys.shortCommand?.testKind || "attack") ? "selected" : ""}>${esc(k.label)}</option>`).join("");
    const presenceOpts = PRESENCE_BENEFITS.map(b =>
      `<option value="${b.key}" ${b.key === (sys.presence?.benefit || "extreme") ? "selected" : ""}>${b.label}</option>`).join("");

    const eRisk    = this._effectiveRisk();
    const riskInfo = RISK_LEVELS.find(r => r.level === eRisk.value);
    const capTxt   = riskInfo?.max == null ? "без предела" : String(riskInfo.max);

    // Не <form>: содержимое DialogV2 уже внутри его формы, вложенная сломала бы
    // button.form, через который читаются поля.
    const content = `<div class="wh-attack-form sq-cmd-form">
      <div class="atk-dlg-header"><span class="atk-weapon-name">${esc(title)}</span><span class="atk-weapon-class">${esc(this.actor.name)}</span></div>
      <div class="atk-dlg-row"><label>Отдаёт:</label>
        <select id="sq-roller">${rollerOpts}</select></div>
      ${kind === "short" ? `<div class="atk-dlg-row"><label>Команда:</label><select id="sq-kind">${shortOpts}</select></div>
      <div class="atk-dlg-row sq-general-row"><label>Вид тестов (Общая):</label><select id="sq-general">${generalOpts}</select></div>
      <div class="atk-dlg-row sq-bid-row" style="display:none">
        <label>Валите Это! (стеков):</label>
        <input id="sq-bid-stacks" type="number" min="0" step="1" value="0"/>
        <span class="sq-cmd-coh">цель — выделенный токен</span>
      </div>` : ""}
      ${kind === "presence" ? `<div class="atk-dlg-row"><label>Преимущество:</label><select id="sq-benefit">${presenceOpts}</select></div>` : ""}
      <div class="atk-dlg-row"><label>Command(F):</label><input id="sq-base" type="number" value="${pool[0].command ?? -20}"/></div>
      <div class="atk-dlg-row"><label>Слаженность:</label><span id="sq-coh" class="sq-cmd-coh">${cohesionBonus(coh, pool[0].key === "coordinator") >= 0 ? "+" : ""}${cohesionBonus(coh, pool[0].key === "coordinator")}</span></div>
      <div class="atk-dlg-row"><label>Правила:</label><span id="sq-rule" class="sq-cmd-coh">0</span></div>
      <div class="atk-dlg-row"><label>Доп. модификатор:</label><input id="sq-mod" type="number" value="0"/></div>
      <div class="atk-dlg-row atk-total-row"><label>Итоговый порог:</label><span id="sq-total">0</span></div>
      <div class="sq-cmd-risk">Риск ${eRisk.value}${eRisk.bonus ? ` (${eRisk.base} +1 — шлем снят)` : ""} — максимум Успехов: <b id="sq-cap">${capTxt}</b></div>
      ${testKindHtml({ label: title })}
      ${diceModeHtml({ preset: pool[0] && hunterHindranceApplies(this._resolve(pool[0].uuid), "command") ? "disadvantage" : "normal" })}
      <div id="auto-outcome-note" class="roll-dlg-note"></div>
    </div>`;

    return foundry.applications.api.DialogV2.wait({
      window: { title: `${title}: ${this.actor.name}` },
      classes: ["warhammer-dbc", "wh-holo", "wh-attack-dialog", "sq-cmd-dialog"],
      position: { width: 400 },
      content,
      buttons: [
        {
          action: "roll", label: "Бросок!", icon: "fas fa-dice-d10", default: true,
          callback: async (event, button) => {
            const form  = button.form;
            const val   = sel => form.querySelector(sel)?.value ?? null;
            const key   = String(form.querySelector("#sq-roller")?.value || "commander");
            const base  = parseInt(form.querySelector("#sq-base").value) || 0;
            const mod   = parseInt(form.querySelector("#sq-mod").value) || 0;
            const isCo  = key === "coordinator";
            const extra = { benefit: form.querySelector("#sq-benefit")?.value,
                            shortKey: form.querySelector("#sq-kind")?.value,
                            testKind: form.querySelector("#sq-general")?.value,
                            bringItDownStacks: parseInt(form.querySelector("#sq-bid-stacks")?.value) || 0,
                            bringItDownTargetUuid: this._commandTargetActor()?.uuid || null };
            const checked = sel => !!form.querySelector(sel)?.checked;
            const tk = readTestKind(val, checked, { label: title });
            const reroll = mergeReroll(null, readDiceChoice(val));
            // mod и Сложность едут ОТДЕЛЬНО от суммы (wdbc-6611): раньше в
            // карточку попадала только Слаженность, и два других слагаемых
            // растворялись в числе Порога без следа.
            await this._executeCommand(kind, key, base + cohesionBonus(coh, isCo) + mod + tk.difficulty,
              { ...extra, mod, difficulty: tk.difficulty }, { ...tk, reroll });
          }
        },
        { action: "cancel", label: "Отмена" }
      ],
      render: (event, dialog) => {
        const form = dialog.element.querySelector("form") ?? dialog.element;
        const roller = form.querySelector("#sq-roller");
        const baseIn = form.querySelector("#sq-base");
        const modIn  = form.querySelector("#sq-mod");
        const ruleOf = () => parseInt(roller?.selectedOptions?.[0]?.dataset.rule) || 0;
        const { updateAutoOutcomeNote } = wireTestKindLive(dialog.element, {
          actor: this.actor, label: title,
          getBaseEff: () => {
            const isCo = String(roller?.value || "commander") === "coordinator";
            const cb   = cohesionBonus(coh, isCo);
            const base = parseInt(baseIn.value) || 0;
            const mod  = parseInt(modIn.value) || 0;
            const difficulty = parseInt(form.querySelector("#test-difficulty")?.value) || 0;
            return base + cb + ruleOf() + mod + difficulty;
          }
        });
        const upd = () => {
          const isCo = String(roller?.value || "commander") === "coordinator";
          const cb   = cohesionBonus(coh, isCo);
          form.querySelector("#sq-coh").textContent = `${cb >= 0 ? "+" : ""}${cb}`;
          const rule = ruleOf();
          form.querySelector("#sq-rule").textContent = `${rule >= 0 ? "+" : ""}${rule}`;
          const base = parseInt(baseIn.value) || 0;
          const mod  = parseInt(modIn.value) || 0;
          form.querySelector("#sq-total").textContent = base + cb + rule + mod;
          updateAutoOutcomeNote();
        };
        roller?.addEventListener("change", ev => {
          baseIn.value = ev.currentTarget.selectedOptions[0]?.dataset.base ?? -20;
          const hunter = ev.currentTarget.selectedOptions[0]?.dataset.hunter === "1";
          const pick = form.querySelector(`.dice-mode-opt[value="${hunter ? "disadvantage" : "normal"}"]`);
          if (pick) pick.checked = true;
          upd();
        });
        [baseIn, modIn].forEach(i => i.addEventListener("input", upd));
        // Вид тестов нужен только Общей Команде.
        const kindSel = form.querySelector("#sq-kind");
        const genRow  = form.querySelector(".sq-general-row");
        const showGen = () => { if (genRow) genRow.style.display = kindSel?.value === "general" ? "" : "none"; };
        kindSel?.addEventListener("change", showGen);
        showGen();
        // Валите Это!/Bring It Down! — только Общая Команда на Атаки, у
        // отдающего Талант. Клик вне поля сам обновит доступные стеки.
        const generalSel = form.querySelector("#sq-general");
        const bidRow  = form.querySelector(".sq-bid-row");
        const showBid = () => {
          if (!bidRow) return;
          const rollerDoc = this._resolve(pool.find(p => p.key === roller?.value)?.uuid);
          const eligible = kindSel?.value === "general" && generalSel?.value === "attack" && hasBringItDown(rollerDoc);
          bidRow.style.display = eligible ? "" : "none";
        };
        kindSel?.addEventListener("change", showBid);
        generalSel?.addEventListener("change", showBid);
        roller?.addEventListener("change", showBid);
        showBid();
        upd();
      }
    });
  }

  /**
   * Исполнение Команды: бросок, Успехи с учётом Риска, эффект и запись
   * состояния. `tk` — Вид теста/Кубик из диалога (rules/test-kind-widget.mjs),
   * необязателен: старые вызовы (без раскатки) продолжают работать Базовым
   * тестом без Кубика.
   */
  async _executeCommand(kind, rollerKey, threshold, extra = {}, tk = {}) {
    const sys    = this.actor.system;
    const roller = this._postData(rollerKey);
    const isCo   = rollerKey === "coordinator";
    const rollerActor = this._resolve(roller.uuid);

    // Немота — Общительность 0 от урона (wdbc-x1nz.2.83): приказ голосом не
    // отдать. Панель «Под моим Присутствием» это проверяла, Отряд — нет.
    if (rollerActor?.system?.conditions?.mute)
      return ui.notifications.warn(`${roller.name}: Немота (Общительность 0 от урона) — не может отдавать Команды.`);
    // Ни Владыка, Ни Слуга (Моритат, 596-r6): только Командное Присутствие.
    const noLord = noLordCommandBlock(rollerActor, kind);
    if (noLord) return ui.notifications.warn(noLord);

    // Модификаторы правил самого отдающего (wdbc-ct65.2, как у панели «Под
    // моим Присутствием»): диалог и старые вызовы передают Порог без них.
    const ruleMods = this._commandRuleMods(roller.uuid);
    threshold += ruleMods.total;

    // Личная Команда любимчику/не любимчику — recipientUuid известен уже
    // здесь (структурное поле, выбранное до броска в UI Листа Отряда).
    const recipientUuid = extra.shortKey === "personal" ? (sys.shortCommand?.recipientUuid || null) : null;
    const rollerDocForPatch = this._resolve(roller.uuid);
    // Protege/Протеже (rules/leadership-talents.mjs): −30 другим Командам,
    // если пенальти уже включено этим боем — не любимчику.
    if (kind === "short") threshold += protegePenalty(rollerDocForPatch, recipientUuid);

    // Экономика действий (wdbc-w8ws): Короткая/Детальная Команда списывают ОД
    // ФАКТИЧЕСКИ выбранного отдающего по-настоящему — Присутствие свободно
    // всегда (title листа), сюда не заходит. Списывается ДО броска (действие
    // потрачено, даже если тест провалится) — тот же порядок, что у
    // triggerBowToAudience (combat/bow-to-audience.mjs). hasActionEconomy/
    // isEncounterActive внутри spendActionPoints сами не спишут ничего у
    // Орды/вне боя — здесь достаточно звать безусловно.
    let protegeTriggered = false;
    if (kind !== "presence" && !extra.free) {
      const rollerDoc = rollerDocForPatch;
      const { actionType, cost: baseCost } = this._commandApCost(kind, rollerDoc, recipientUuid);
      protegeTriggered = kind === "short" && protegeFreeCommandActive(rollerDoc, recipientUuid);
      // Фрейм Доминус: доп. полудействие в Ход на командование (rules/frames.mjs).
      const dominus = dominusDiscount(rollerDoc, baseCost);
      const cost = dominus.cost;
      // ОД, Доминус, Танковый Командир, Протеже пишутся в отдающего: в бою Команду за чужого персонажа бросает его
      // владелец (или МИ). Вне боя писать нечего — бросать за НИП-сержанта можно, как раньше (ревью 27.12).
      const writesRoller = (cost > 0 && isEncounterActive() && hasActionEconomy(rollerDoc)) || protegeTriggered || dominus.used
        || this._tankCommanderFree(kind, rollerDoc, recipientUuid);
      if (rollerDoc && !rollerDoc.isOwner && writesRoller)
        return ui.notifications.warn(`${roller.name || "Отдающий"}: в бою Команду бросает владелец этого персонажа или МИ — ОД списать некому.`);
      // physical:false — приказ голосом, см. shortApGate выше (wdbc-x1nz.2.88).
      if (!await spendActionPoints(rollerDoc, cost, { physical: false })) {
        ui.notifications.warn(`${roller.name || "Отдающий"}: не хватает ОД на ${actionType} (нужно ${cost}).`);
        return;
      }
      if (dominus.used && rollerDoc) await markDominusHalfActionUsed(rollerDoc);
      if (this._tankCommanderFree(kind, rollerDoc, recipientUuid)) await markCapabilityUsed(rollerDoc, "tankCommander", "turn");
      // Протеже закрепляет любимчика (если ещё не выбран) и пенальти −30
      // другим — списывается сразу после траты ОД, независимо от исхода
      // броска (действие потрачено в любом случае).
      if (protegeTriggered) await rollerDoc.update(protegeActivationPatch(rollerDoc, recipientUuid));
    }

    // Переброс/Кубик — тот же путь, что у общего диалога Навыка/Характеристики.
    const reroll = tk.reroll || null;
    const { rv, rolls, rerollNote } = await rollD100WithReroll(reroll);

    // Бросает командир, а не Отряд: его Критические диапазоны, автопровалы и
    // Сверхъестественная F. Отряд — запасной вариант для недоступного поста.
    const testActor = rollerActor ?? this.actor;
    const outcome = await resolveKindOutcome(testActor, {
      baseEff: threshold, rv,
      combined: tk.combined, extended: tk.extended, opposed: tk.opposed,
      ctx: { actor: testActor, kind: "skill", skill: "command", char: "fel", targetActor: this._commandTargetActor() }
    });
    const ok  = outcome.success;
    const deg = outcome.deg;

    // Потолок Успехов от Риска — и у Координатора: книга освобождения не
    // даёт, а «Несколько Командиров» сравнивает Успехи командиров И
    // координаторов «с учётом Риска» (было исключение, wdbc-x1nz.2).
    const eRisk  = this._effectiveRisk(rollerKey);
    const cap    = eRisk.cap;
    const capped = ok && cap != null && deg > cap;
    // War Chant/Боевая Песнь (rules/leadership-talents.mjs): +1 Успех против
    // подпевающей цели — книга «после лимитов от Риска», поэтому добавлен
    // ПОСЛЕ capped, не участвует в самом капе.
    const singAlongBonus = ok ? warChantSingAlongBonus(this._commandTargetActor(), game.actors ?? []) : 0;
    const sux    = (ok ? (capped ? cap : deg) : 0) + singAlongBonus;

    let effect = "", update = {};

    if (kind === "presence") {
      const bKey = extra.benefit || sys.presence?.benefit || "extreme";
      const b    = PRESENCE_BENEFITS.find(x => x.key === bKey) || PRESENCE_BENEFITS[0];
      if (ok) update = { "system.presence.active": true, "system.presence.benefit": bKey };
      effect = `<div class="sq-chat-effect"><b>${esc(b.label)}</b><div class="sq-chat-desc">${esc(b.desc)}</div></div>` +
        (ok ? `<div class="sq-chat-note">Присутствие активно до конца боя или до потери Командования.</div>` : "");
    }
    else if (kind === "short") {
      const cKey = extra.shortKey || sys.shortCommand?.key || "inspire";
      const c    = SHORT_COMMANDS.find(x => x.key === cKey) || SHORT_COMMANDS[0];
      const testKind = extra.testKind || sys.shortCommand?.testKind || "attack";
      // Bring It Down!/Валите Это! (rules/leadership-talents.mjs): стеки,
      // заявленные в диалоге, клэмпятся по РЕАЛЬНЫМ Успехам этого броска —
      // игрок мог целиться на бОльшее, чем в итоге выпало.
      const bidEligible = ok && cKey === "general" && testKind === "attack" && hasBringItDown(rollerActor);
      const bidStacks = bidEligible
        ? Math.min(Math.max(0, parseInt(extra.bringItDownStacks) || 0), bringItDownMaxStacks(sux)) : 0;
      const bidTargetUuid = bidStacks > 0 ? (extra.bringItDownTargetUuid || "") : "";
      const bonus = sux * c.mult + bringItDownAccuracyPenalty({ active: true, key: cKey, testKind, bringItDownStacks: bidStacks });
      if (ok) update = {
        "system.shortCommand.active": true, "system.shortCommand.key": cKey,
        "system.shortCommand.successes": sux,
        ...(cKey === "general" ? { "system.shortCommand.testKind": testKind } : {}),
        "system.shortCommand.bringItDownStacks": bidStacks,
        "system.shortCommand.bringItDownTargetUuid": bidTargetUuid,
        ...stampFields("system.shortCommand.", issueStamp(roller.uuid)),
        // Короткая Команда даёт и все преимущества Командного Присутствия.
        ...(isCo ? {} : { "system.presence.active": true })
      };
      const kindLabel = cKey === "general" ? generalKindLabel(testKind) : "";
      const bidNote = bidStacks > 0
        ? `<div class="sq-chat-note">${rollIcon("target", "#ff8a8a")}Валите Это!: −${bidStacks * BRING_IT_DOWN_PENALTY_PER_STACK} к бонусу попадания → +${bidStacks}d10 урона по выбранной цели.</div>` : "";
      effect = `<div class="sq-chat-effect"><b>${esc(c.label)}</b>${kindLabel ? ` (${esc(kindLabel)})` : ""} — бонус <b class="sq-chat-big">+${bonus}</b> (${sux}×${c.mult}${bidStacks ? ` −${bidStacks * BRING_IT_DOWN_PENALTY_PER_STACK}` : ""})
        <div class="sq-chat-desc">${esc(c.desc)}</div>
        ${ok ? `<div class="sq-chat-note">Бонус сам учитывается в бросках подчинённых до начала следующего Хода отдающего.</div>` : ""}${bidNote}</div>`;

      // Voice of God/Глас Божий (wdbc-sk8s): успешная Личная Команда,
      // отдана Командиром (не Координатором — тот лишь советует, см.
      // комментарий выше про потолок Успехов), Риск 4+, лимит ½Inf.b/бой —
      // структурный получатель (system.shortCommand.recipientUuid) получает
      // временное Очко Бесчестия (module/rules/temp-infamy.mjs).
      if (ok && !isCo && cKey === "personal") {
        const commanderDoc = this._resolve(roller.uuid);
        if (voiceOfGodAvailable(commanderDoc, sys.risk)) {
          const recipientDoc = this._resolve(sys.shortCommand?.recipientUuid || "");
          // Получатель другого игрока — Очко выдаёт ГМ (command-state.mjs::applySquadWriteRelay, QA 27.12).
          const given = recipientDoc && (recipientDoc.isOwner
            ? (await applyVoiceOfGod(commanderDoc, recipientDoc), true)
            : await relaySquadWrite(this.actor, "voiceGrant", { memberUuid: recipientDoc.uuid, commanderUuid: roller.uuid },
              `Глас Божий — ${recipientDoc.name}`));
          if (given) {
            effect += `<div class="sq-chat-note">${rollIcon("crown", "#ffd24d")}Глас Божий: <b>${esc(recipientDoc.name)}</b> получает временное Очко Бесчестия (только Переброс/Усиление/Успех этой Команды).</div>`;
          }
        }
      }
    }
    else if (kind === "detail") {
      if (ok) update = {
        "system.detailCommand.active": true, "system.detailCommand.successes": sux,
        "system.detailCommand.picks": [], "system.detailCommand.coverSuccesses": 0,
        "system.detailCommand.tactic": "",
        ...stampFields("system.detailCommand.", issueStamp(roller.uuid)),
        ...(isCo ? {} : { "system.presence.active": true })
      };
      const list = DETAIL_COMMANDS.map(c =>
        `<div class="sq-chat-detail${sux >= c.cost ? " sq-chat-afford" : ""}"><span class="sq-chat-cost">${c.cost}</span> ${esc(c.label)}</div>`).join("");
      effect = `<div class="sq-chat-effect"><b>Успехов на эффекты: ${sux}</b><div class="sq-chat-details">${list}</div>
        <div class="sq-chat-note">Выберите эффекты на вкладке «Команды» — Успехи спишутся автоматически.</div></div>`;
    }

    if (ok && Object.keys(update).length) await this.actor.update(update);

    const coh = Number(sys.derived?.cohesion) || 0;
    const cohMod = cohesionBonus(coh, isCo);
    const title = { presence: "Командное Присутствие", short: "Короткая Команда", detail: "Детальная Команда" }[kind];
    // Боевые Жесты: Оглохшим — не более одной Короткой Команды в Раунд.
    const signsUsed = kind === "short" && !isCapabilityAvailable(this.actor, "battleSigns", "round");
    const missed = ok ? this._notReachedBy(kind, { ...extra, signsUsed }) : "";
    if (ok && kind === "short" && (sys.members || []).some(m => { const d = this._memberData(m); return !d.missing && d.reach?.signsOnly; })) {
      await markCapabilityUsed(this.actor, "battleSigns", "round");
    }
    // Чумной Пастырь (wdbc-w8ws) — только Короткая/Детальная Команда, не
    // Присутствие (мутация прямо называет «Команду», Присутствие — отдельный
    // книжный термин).
    const plague = (ok && kind !== "presence") ? await this._applyPlagueShepherd(roller.uuid, sux) : "";
    // Back to Back/Спиной к Спине (bd wdbc-3w7lo): после ЛЮБОЙ успешной
    // Команды — кнопка раздачи Fanatic себе и подчинённым.
    const backToBack = ok ? backToBackGrantSectionHtml(rollerActor) : "";

    // Класс sq-chat — корневой класс карточек Отряда, за него цепляется вёрстка
    // блоков команды (styles/sheets/squad-sheet.css). В чат идут ВСЕ кубики, а
    // не только зачтённый: при перебросе отброшенный тоже виден (wdbc-e3k9).
    await postTestCard(this.actor, testCardHtml({
      classes: "sq-chat",
      icon: rollIcon("crown", "#4dffa6"),
      title: `${esc(title)}${outcome.kindLabel ? ` · ${outcome.kindLabel}` : ""} — ${esc(this.actor.name)}`,
      // wdbc-fyvv: плашка несёт итоговый Порог; кто бросает («Командир: Имя») —
      // роль, не характеристика, и в короткую ячейку Режим не ложится, поэтому
      // остаётся частью подсказки Порога (base — строка, не число, и это ОК).
      threshold: rollStatLine({
        base: `${roller.label}: ${roller.name}`,
        parts: [
          `Слаженность ${cohMod >= 0 ? "+" : ""}${cohMod}${isCo ? " (половинный — Координатор)" : ""}`,
          ...ruleMods.parts,
          extra.mod ? `мод. ${extra.mod >= 0 ? "+" : ""}${extra.mod}` : "",
          extra.difficulty ? `📊 Сложность ${extra.difficulty >= 0 ? "+" : ""}${extra.difficulty}` : ""
        ],
        threshold, rv
      }),
      lines: [outcome.combinedLine],
      rerollNote,
      critLine: outcome.critLine,
      outcome: ok
        ? outcomeHtml(true, `Успех — ${deg} ${_degWord(deg)}${capped ? `, срезано Риском ${sys.risk} до ${cap}` : ""}`)
        : outcomeHtml(false, `Провал — ${deg} ${_degWord(deg)}`),
      sections: [outcome.extendedLine, outcome.opposedLine, effect, missed, plague, backToBack]
    }), { rolls, ...(outcome.failUndo ? { flags: { "warhammer-dbc": { failUndo: cardFailUndo(testActor, outcome.failUndo) } } } : {}) });
  }

  /**
   * До кого отданное не дошло. Орде из состава Команды не достаются вовсе, а
   * из Присутствия — только эффекты 1 и 3, и молчать об этом нельзя: игрок
   * иначе раздаст бонус всему отряду, включая толпу.
   */
  _notReachedBy(kind, extra = {}) {
    const benefit = kind === "presence"
      ? (extra.benefit || this.actor.system.presence?.benefit || "extreme") : "";
    const shortKey = kind === "short" ? (extra.shortKey || this.actor.system.shortCommand?.key || "inspire") : "";
    const rows = (this.actor.system.members || [])
      .map(m => this._memberData(m))
      .filter(m => !m.missing);
    // Проваливший Мораль (не Оглох/не без сознания и не Орда) всё же слышит
    // «Укрепление Морали» целиком, а из Детальной — только «Храбрость».
    const moraleReach = m => (m.reach.moraleLost && !m.reach.blockedBy && !m.isHorde)
      ? moraleLostReach(kind, shortKey) : "";
    const missed = rows.filter(m =>
      (kind === "presence" ? !m.reach.presenceApplies
        : !m.reach.commands || (m.reach.signsOnly && (kind === "detail" || extra.signsUsed))) && !moraleReach(m));
    const partial = rows.filter(m => !m.reach.commands && moraleReach(m) === "bravery");

    // Причина у каждого бойца своя — в скобках у имени (Оглох/Без сознания,
    // wdbc-x1nz.2.90; Орда; проваленная Мораль).
    const reason = m => m.reach.blockedBy || (m.reach.signsOnly ? (kind === "short" ? "Жестами — одна Команда в Раунд" : "Оглох: только Короткие Команды жестами") : "") || (m.isHorde ? "Орда" : (m.reach.moraleLost ? "провалил Мораль" : ""));
    const named = list => list.map(m => esc(m.name) + (reason(m) ? ` (${reason(m)})` : "")).join(", ");
    const why = kind === "presence"
      ? `выбранное преимущество (эффект ${presenceNumber(benefit)}) до них не доходит`
      : "Команды до них не доходят (Орде — лишь эффекты 1 и 3 Присутствия)";
    return [
      missed.length ? `<div class="sq-chat-note sq-chat-missed">Не получают: <b>${named(missed)}</b> — ${why}.</div>` : "",
      partial.length ? `<div class="sq-chat-note sq-chat-missed">Только «Храбрость»: <b>${named(partial)}</b> — провалили тест Морали.</div>` : ""
    ].join("");
  }

  /**
   * Подчинённые, до которых Команды вообще доходят (не Орда — commandReachFor),
   * резолвнутые в документы. Общий список для Чумного Пастыря — и гранта
   * аблатива (_applyPlagueShepherd), и проверки «все заражены» (экономика
   * действий, _prepareContext/_commandApCost).
   */
  _commandReachableMemberDocs() {
    return (this.actor.system.members || [])
      .map(m => ({ uuid: m.uuid, data: this._memberData(m) }))
      .filter(x => !x.data.missing && x.data.reach.commands)
      .map(x => this._resolve(x.uuid));
  }

  /**
   * Экономика действий Короткой/Детальной Команды (wdbc-w8ws) — обычная
   * стоимость Полудействие/Полное действие, но Чумной Пастырь (сам отдающий
   * заражён И все подчинённые, до которых Команды доходят, тоже заражены)
   * срезает её на тир: Полудействие → Свободное, Полное → Полудействие.
   * rollerDoc — ФАКТИЧЕСКИЙ отдающий (может быть Координатором, не только
   * activeCommander предварительного гейта в _prepareContext).
   */
  /**
   * recipientUuid — только у Личной Команды (extra.shortKey==="personal"),
   * известен лишь на реальном исполнении (_executeCommand); превью в
   * _prepareContext зовёт без него — Protege/Frontline Commander там не
   * показываются заранее, экономика ОД на самом броске всё равно верна.
   */
  _commandApCost(kind, rollerDoc, recipientUuid = null) {
    const base = kind === "detail" ? "Полное действие" : "Полудействие";
    const discounted = { "Полное действие": "Полудействие", "Полудействие": "Свободное действие" };
    let actionType = plagueShepherdFreeCommandActive(rollerDoc, this._commandReachableMemberDocs())
      ? discounted[base] : base;
    // Protege/Протеже: Личная Команда любимчику — свободное действие, раз в Ход.
    if (kind === "short" && protegeFreeCommandActive(rollerDoc, recipientUuid)) actionType = "Свободное действие";
    // Frontline Commander/Фронтовой Командир: связан в рукопашной — Короткая
    // свободна, Детальная — полудействие (не ниже, даже если уже дешевле).
    // Танковый Командир: Короткая Команда экипажу своей машины — свободно, раз в Ход.
    if (this._tankCommanderFree(kind, rollerDoc, recipientUuid)) actionType = "Свободное действие";
    if (frontlineCommanderMeleeFree(rollerDoc)) {
      actionType = kind === "detail" ? "Полудействие" : "Свободное действие";
    }
    return { actionType, cost: apCostForActionType(actionType) };
  }

  /** Танковый Командир (combat/ace-operator.mjs): свободная Короткая Команда экипажу ещё не истрачена в этот Ход. */
  _tankCommanderFree(kind, rollerDoc, recipientUuid = null) {
    if (kind !== "short" || !rollerDoc) return false;
    const recipients = recipientUuid ? [this._resolve(recipientUuid)] : this._commandReachableMemberDocs();
    return tankCommanderFreeCommand(rollerDoc, recipients, game.actors) && isCapabilityAvailable(rollerDoc, "tankCommander", "turn");
  }

  /**
   * Чумной Пастырь (wdbc-w8ws): успешная Команда/Брифинг отдающего с этой
   * Мутацией — подчинённые с покровительством Нургла, до которых Команды
   * вообще доходят (см. commandReachFor — не Орда), дополнительно получают
   * Успехи аблативных Ран, не складывая их с прошлой командой. Возвращает
   * строку для чат-карточки, либо "" — нет Мутации/нулевые Успехи/некому давать.
   */
  async _applyPlagueShepherd(commanderUuid, sux) {
    if (!sux) return "";
    const commanderDoc = this._resolve(commanderUuid);
    if (!hasPlagueShepherd(commanderDoc)) return "";

    const recipients = this._commandReachableMemberDocs()
      .filter(doc => doc?.system?.patronGod === "nurgle");
    if (!recipients.length) return "";

    const names = [];
    // Боец другого игрока — через ГМа (command-state.mjs::applyPlagueShepherdTo, QA 27.12).
    for (const doc of recipients) if (await applyPlagueShepherdTo(this.actor, doc, sux, commanderUuid)) names.push(doc.name);
    if (!names.length) return "";
    return `<div class="sq-chat-note">${rollIcon("bolt", "#7a9c3f")}Чумной Пастырь: <b>${esc(names.join(", "))}</b> — аблативные Раны <b>${sux}</b> (не складывается с прошлой командой).</div>`;
  }

  /** Покупка/отмена эффекта Детальной Команды за накопленные Успехи. */
  async _toggleDetailPick(key) {
    const def = DETAIL_COMMANDS.find(c => c.key === key); if (!def) return;
    const dc    = this.actor.system.detailCommand || {};
    const picks = (Array.isArray(dc.picks) ? dc.picks : []).filter(k => typeof k === "string");
    const sux   = Number(dc.successes) || 0;

    if (picks.includes(key)) {
      const undo = { "system.detailCommand.picks": picks.filter(k => k !== key) };
      // Отмена «Сплочения» забирает и выданные +5: иначе снять-и-купить заново
      // поднимало Слаженность на +5 за каждый круг из тех же Успехов.
      if (key === "rally") {
        const cur = Number(this.actor.system.cohesion?.value) || 0;
        undo["system.cohesion.value"] = Math.max(-COHESION_LIMIT, cur - 5);
      }
      if (key === "cover") undo["system.detailCommand.coverSuccesses"] = 0;
      if (key === "tactics") {
        undo["system.detailCommand.tactic"] = "";
        await removeTacticGrants(this.actor.uuid);
      }
      await this.actor.update(undo);
      return;
    }
    if (key === "rally" && !this.actor.system.derived?.belowStart)
      return ui.notifications.warn("«Сплочение» работает, только если Слаженность ниже стартовой на миссию.");

    const left = sux - detailSpentOf({ ...dc, picks }, DETAIL_COMMANDS);
    if (left < def.cost)
      return ui.notifications.warn(`Не хватает Успехов: нужно ${def.costLabel || def.cost}, осталось ${Math.max(0, left)}.`);

    const update = { "system.detailCommand.picks": [...picks, key] };
    // «Сплочение» немедленно поднимает Слаженность на +5.
    if (key === "rally") {
      const cur = Number(this.actor.system.cohesion?.value) || 0;
      update["system.cohesion.value"] = Math.min(COHESION_LIMIT, cur + 5);
    }
    // «Прикрытие (3+ Успеха)»: в него уходят все оставшиеся Успехи.
    if (key === "cover") update["system.detailCommand.coverSuccesses"] = left;
    let tactic = null;
    if (key === "tactics") {
      tactic = await pickTacticDialog();
      if (!tactic) return;
      update["system.detailCommand.tactic"] = tactic;
    }
    await this.actor.update(update);

    // «Храбрость»: подчинённые сразу выходят из Подавления и Шока.
    if (key === "bravery") {
      const freed = await applyBraveryNow(this.actor);
      if (freed.length) ui.notifications.info(`Храбрость: сняты Подавление/Шок — ${freed.join(", ")}.`);
    }
    if (tactic) {
      const given = await grantTacticTalent(this.actor, tactic);
      const label = TACTIC_TALENTS.find(t => t.key === tactic)?.label || tactic;
      ui.notifications.info(given.length
        ? `Особая Тактика: «${label}» — ${given.join(", ")}.`
        : `Особая Тактика: «${label}» — выдать некому (нет прав на листы подчинённых или Талант уже есть).`);
    }
  }

  /** Брифинг: комбинированный тест Command(I)−10 и Logic(I)−10. */
  async _briefingRoll() {
    const cmd = this._postData("commander").filled ? this._postData("commander") : this._postData("leader");
    if (!cmd.filled) return ui.notifications.warn("Нужен Командир или Лидер, чтобы провести брифинг.");
    const noLord = noLordCommandBlock(this._resolve(cmd.uuid), "briefing");
    if (noLord) return ui.notifications.warn(noLord);

    // Оба навыка проходят через Интеллект: базовое значение = ранг навыка,
    // пересчитанный с F/Ag на I, поэтому берём I и ранговый бонус самого навыка.
    const intTotal = cmd.int ?? 0;
    const felTotal = cmd.fel ?? 0;
    const cmdRank  = (cmd.command ?? -20) - felTotal;              // ранговый бонус Command
    const logRank  = (cmd.logic ?? -20) - (cmd.int ?? 0);          // ранговый бонус Logic (уже на I)
    const cmdTarget = intTotal + cmdRank - 10;
    const logTarget = intTotal + logRank - 10;
    // Целеустремлённый Охотник: Брифинг — тест Command, Помеха стоит заранее (Sahara task-fef6).
    const hunter = hunterHindranceApplies(this._resolve(cmd.uuid), "command");

    const content = `<div class="wh-attack-form sq-cmd-form">
      <div class="atk-dlg-header"><span class="atk-weapon-name">Брифинг</span><span class="atk-weapon-class">${esc(cmd.name)}</span></div>
      <div class="sq-cmd-hint">Комбинированный тест: обе части бросаются одним d100, Успехи — по худшей из них.</div>
      <div class="atk-dlg-row"><label>Command(I)−10:</label><input id="sq-b1" type="number" value="${cmdTarget}"/></div>
      <div class="atk-dlg-row"><label>Logic(I)−10:</label><input id="sq-b2" type="number" value="${logTarget}"/></div>
      <div class="atk-dlg-row"><label>Доп. модификатор:</label><input id="sq-mod" type="number" value="0"/></div>
      ${difficultyHtml()}
      ${hunter ? `<div class="sq-cmd-hint">Целеустремлённый Охотник: на Command — Помеха (выбрана ниже).</div>` : ""}
      ${diceModeHtml({ preset: hunter ? "disadvantage" : "normal" })}
    </div>`;

    return foundry.applications.api.DialogV2.wait({
      window: { title: `Брифинг: ${this.actor.name}` },
      classes: ["warhammer-dbc", "wh-holo", "wh-attack-dialog", "sq-cmd-dialog"],
      position: { width: 400 },
      content,
      buttons: [
        {
          action: "roll", label: "Бросок!", icon: "fas fa-dice-d10", default: true,
          callback: async (event, button) => {
            const form = button.form;
            const val  = sel => form.querySelector(sel)?.value ?? null;
            const mod = parseInt(form.querySelector("#sq-mod").value) || 0;
            const difficulty = readDifficulty(val);
            const t1  = (parseInt(form.querySelector("#sq-b1").value) || 0) + mod + difficulty;
            const t2  = (parseInt(form.querySelector("#sq-b2").value) || 0) + mod + difficulty;
            const reroll = mergeReroll(null, readDiceChoice(val));
            const { rv, rolls, rerollNote } = await rollD100WithReroll(reroll);
            const crit = resolveTest({ actor: this.actor, kind: "skill", skill: "command" }).crit;
            const ok1 = testOutcome(rv, t1, { crit }).success, ok2 = testOutcome(rv, t2, { crit }).success;
            const ok  = ok1 && ok2;
            // Комбинированный тест (свой, книжный: успех по худшему порогу) —
            // не трогаем, только Сложность/Кубик/Крит поверх него.
            const worst = Math.min(t1, t2);
            const deg   = testOutcome(rv, worst, { crit }).deg;
            const sux   = ok ? deg : 0;
            const power = Math.floor((cmd.intBonus ?? 0) / 2);
            const critLine = critLineHtml(criticalOutcome(rv, crit));

            if (ok) await this.actor.update({ "system.briefing.successes": sux });
            // Чумной Пастырь (wdbc-w8ws) — «Команда ИЛИ Брифинг» одинаково.
            const plague = ok ? await this._applyPlagueShepherd(cmd.uuid, sux) : "";

            // Порог здесь двойной (обе части комбинированного теста) — строка
            // своя, готовой. В чат идут все кубики, включая отброшенный при
            // перебросе (wdbc-e3k9).
            await postTestCard(this.actor, testCardHtml({
              classes: "sq-chat",
              icon: rollIcon("chart", "#4dffa6"),
              title: `Брифинг — ${esc(this.actor.name)}`,
              threshold: `<div class="roll-threshold">${esc(cmd.name)} · Command(I)−10: <b>${t1}</b> · Logic(I)−10: <b>${t2}</b>
                  ${difficulty !== 0 ? ` (Сложность ${difficulty >= 0 ? "+" : ""}${difficulty})` : ""}</div>`,
              rv,
              rerollNote,
              critLine,
              outcome: ok
                ? outcomeHtml(true, `Успех — ${deg} ${_degWord(deg)}`)
                : outcomeHtml(false, `Провал${!ok1 ? " (Command)" : ""}${!ok2 ? " (Logic)" : ""}`),
              sections: [
                ok ? `<div class="sq-chat-effect">Подчинённые получают <b>${sux}</b> Ход(ов) в следующем бою с преимуществами
                  Короткой Команды силой <b>${power}</b> Успехов (½ I.b, окр.▼), по выбору их Лидера.</div>` : "",
                plague
              ]
            }), { rolls });
          }
        },
        { action: "cancel", label: "Отмена" }
      ]
    });
  }

  /** Приказ подчинённому: встречный тест Command(F)+0 vs W+0. */
  async _orderRoll() {
    const cmd = this._postData("commander").filled ? this._postData("commander") : this._postData("leader");
    if (!cmd.filled) return ui.notifications.warn("Приказы отдаёт Командир (или Лидер) — назначьте пост.");
    if (this._resolve(cmd.uuid)?.system?.conditions?.mute)
      return ui.notifications.warn(`${cmd.name}: Немота (Общительность 0 от урона) — не может отдавать приказы.`);
    const members = (this.actor.system.members || []).map(m => this._memberData(m)).filter(m => !m.missing);
    if (!members.length) return ui.notifications.warn("В отряде нет доступных участников.");

    const coh = Number(this.actor.system.derived?.cohesion) || 0;
    const opts = members.map((m, i) =>
      `<option value="${m.id}" ${i === 0 ? "selected" : ""} data-wp="${m.wp ?? 0}">${esc(m.name)} — W ${m.wp ?? "—"}</option>`).join("");

    const content = `<div class="wh-attack-form sq-cmd-form">
      <div class="atk-dlg-header"><span class="atk-weapon-name">Приказ</span><span class="atk-weapon-class">Command(F)+0 vs W+0</span></div>
      <div class="sq-cmd-hint">Свободное действие. При победе Командира подчинённый вынужден следовать приказу.</div>
      <div class="atk-dlg-row"><label>Подчинённый:</label><select id="sq-target">${opts}</select></div>
      <div class="atk-dlg-row"><label>Command(F):</label><input id="sq-base" type="number" value="${cmd.command ?? -20}"/></div>
      <div class="atk-dlg-row"><label>Слаженность:</label><span class="sq-cmd-coh">${coh >= 0 ? "+" : ""}${coh}</span></div>
      <div class="atk-dlg-row"><label>Порог подчинённого (W):</label><input id="sq-wp" type="number" value="${members[0].wp ?? 0}"/></div>
      <div class="atk-dlg-row"><label>Приказ:</label><input id="sq-text" type="text" placeholder="Что приказано"/></div>
    </div>`;

    return foundry.applications.api.DialogV2.wait({
      window: { title: `Приказ: ${this.actor.name}` },
      classes: ["warhammer-dbc", "wh-holo", "wh-attack-dialog", "sq-cmd-dialog"],
      position: { width: 400 },
      content,
      buttons: [
        {
          action: "roll", label: "Бросок!", icon: "fas fa-dice-d10", default: true,
          callback: async (event, button) => {
            const form  = button.form;
            const tgtId = String(form.querySelector("#sq-target").value || "");
            const tgt   = members.find(m => m.id === tgtId);
            const cTgt  = (parseInt(form.querySelector("#sq-base").value) || 0) + coh;
            const wTgt  = parseInt(form.querySelector("#sq-wp").value) || 0;
            const text  = String(form.querySelector("#sq-text").value || "");

            const rc = await new Roll("1d100").evaluate();
            const rw = await new Roll("1d100").evaluate();
            const crit = resolveTest({ actor: this.actor, kind: "skill", skill: "command" }).crit;
            const okC = testOutcome(rc.total, cTgt, { crit }).success, okW = testOutcome(rw.total, wTgt).success;
            const degC = okC ? testOutcome(rc.total, cTgt, { crit }).deg : 0;
            const degW = okW ? testOutcome(rw.total, wTgt).deg : 0;
            // Встречный тест: побеждает успешный с бо́льшим числом Успехов;
            // при равенстве — сопротивляющийся (приказ не продавлен). Своя
            // механика, не трогаем — только Крит на броске Командира (сторона
            // подчинённого не привязана к реальному актору с правилами).
            const cmdWins = okC && (!okW || degC > degW);
            const critLine = critLineHtml(criticalOutcome(rc.total, crit));

            // Обе стороны встречного теста и текст приказа идут своими
            // строками: у каждой стороны свой Порог и свой бросок в одной
            // строке, общего «Порога» у карточки нет.
            await postTestCard(this.actor, testCardHtml({
              classes: "sq-chat",
              icon: rollIcon("shield", "#4dffa6"),
              title: `Приказ — ${esc(cmd.name)} → ${esc(tgt?.name || "")}`,
              lines: [
                text ? `<div class="sq-chat-order">«${esc(text)}»</div>` : "",
                `<div class="roll-threshold">Command(F) <b>${cTgt}</b> → бросок <b>${rc.total}</b>${okC ? ` (${degC} ${_degWord(degC)})` : " — провал"}</div>`,
                critLine,
                `<div class="roll-threshold">W подчинённого <b>${wTgt}</b> → бросок <b>${rw.total}</b>${okW ? ` (${degW} ${_degWord(degW)})` : " — провал"}</div>`
              ],
              outcome: cmdWins
                ? outcomeHtml(true, "Командир побеждает — подчинённый вынужден следовать приказу")
                : outcomeHtml(false, "Подчинённый устоял — приказ не продавлен"),
              sections: [`<div class="sq-chat-note">Игровой персонаж получает преимущества Команд только если признаёт авторитет Командира; иначе его Команды считаются как от Координатора.</div>`]
            }), { rolls: [rc, rw] });
          }
        },
        { action: "cancel", label: "Отмена" }
      ],
      render: (event, dialog) => {
        const form = dialog.element.querySelector("form") ?? dialog.element;
        form.querySelector("#sq-target").addEventListener("change", ev => {
          form.querySelector("#sq-wp").value = ev.currentTarget.selectedOptions[0]?.dataset.wp ?? 0;
        });
      }
    });
  }

  /**
   * Ход по Брифингу: «за каждый Успех … подчинённые могут на один Ход получить
   * преимущества Короткой Команды с ½I.b командира Успехов (по выбору их
   * Лидера)». Без броска; гаснет на смене Раунда (giverUuid "briefing").
   */
  async _briefingUse() {
    const left = Number(this.actor.system.briefing?.successes) || 0;
    if (left <= 0) return ui.notifications.warn("Ходов Брифинга не осталось.");
    const cmd = this._postData("commander").filled ? this._postData("commander") : this._postData("leader");
    const power = Math.floor((cmd.intBonus ?? 0) / 2);
    if (power <= 0) return ui.notifications.warn("½ I.b командира — 0 Успехов: Брифинг ничего не даёт.");
    const sys = this.actor.system;
    const opts = SHORT_COMMANDS.map(c => `<option value="${c.key}">${esc(c.label)} (+${power * c.mult})</option>`).join("");
    const gen = GENERAL_COMMAND_KINDS.map(k =>
      `<option value="${k.key}" ${k.key === (sys.shortCommand?.testKind || "attack") ? "selected" : ""}>${esc(k.label)}</option>`).join("");
    const pick = await foundry.applications.api.DialogV2.prompt({
      window: { title: `Ход по Брифингу — ${this.actor.name}` },
      classes: ["warhammer-dbc", "wh-holo"],
      content: `<div class="wh-attack-form sq-cmd-form">
        <div class="sq-cmd-hint">Короткая Команда силой <b>${power}</b> Успехов до конца Раунда. Осталось Ходов: ${left}.</div>
        <div class="atk-dlg-row"><label>Команда:</label><select id="sq-kind">${opts}</select></div>
        <div class="atk-dlg-row"><label>Вид тестов (Общая):</label><select id="sq-general">${gen}</select></div>
        <div class="sq-cmd-hint">Получатель Личной Команды — поле «Получатель» на листе.</div></div>`,
      ok: { label: "Применить", callback: (event, button) => ({
        key: button.form.querySelector("#sq-kind")?.value || "inspire",
        testKind: button.form.querySelector("#sq-general")?.value || "attack" }) }
    }).catch(() => null);
    if (!pick) return;
    await this.actor.update({
      "system.briefing.successes": left - 1,
      "system.shortCommand.active": true, "system.shortCommand.key": pick.key,
      "system.shortCommand.successes": power,
      ...(pick.key === "general" ? { "system.shortCommand.testKind": pick.testKind } : {}),
      ...stampFields("system.shortCommand.", issueStamp("briefing"))
    });
    const c = SHORT_COMMANDS.find(x => x.key === pick.key) || SHORT_COMMANDS[0];
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result sq-chat"><div class="roll-header">${rollIcon("chart", "#4dffa6")}Ход по Брифингу — ${esc(this.actor.name)}</div>
        <div class="sq-chat-effect"><b>${esc(c.label)}</b>${pick.key === "general" ? ` (${esc(generalKindLabel(pick.testKind))})` : ""} — бонус <b class="sq-chat-big">+${power * c.mult}</b> (${power}×${c.mult})</div>
        <div class="sq-chat-note">До конца Раунда; бонус сам учитывается в бросках подчинённых. Осталось Ходов Брифинга: ${left - 1}.</div></div>`
    });
  }

  /**
   * Подвиг: после подвига Лидера (решает ГМ) — Присутствие активируется само,
   * Короткая Команда свободным действием. Command+0, если не изучен, и вместо
   * F — W или Характеристика подвига. forceChar — Героический Конец на 5+
   * Успехов («только через W»).
   */
  async _featRoll({ forceChar = "", rollerKey = "" } = {}) {
    const key = rollerKey || (this._postData("leader").filled ? "leader" : "commander");
    const p = this._postData(key);
    if (!p.filled || p.missing) return ui.notifications.warn("Подвиг совершает Лидер (или Командир) — назначьте пост.");
    const doc = this._resolve(p.uuid);
    const ch = doc?.system?.characteristics ?? {};
    // Ранг Command поверх F; неизученный считается +0.
    const rank = Math.max(0, (Number(p.command) || 0) - (Number(p.fel) || 0));
    const CHARS = [["fel", "F"], ["wp", "W"], ["ws", "WS"], ["bs", "BS"], ["s", "S"], ["t", "T"], ["ag", "A"], ["per", "P"], ["int", "I"]];
    const list = forceChar ? CHARS.filter(([k]) => k === forceChar) : CHARS;
    const charOpts = list.map(([k, l]) => `<option value="${k}">${l} ${ch[k]?.total ?? 0}</option>`).join("");
    const shortOpts = SHORT_COMMANDS.map(c => `<option value="${c.key}">${esc(c.label)} (Успехи×${c.mult})</option>`).join("");
    const gen = GENERAL_COMMAND_KINDS.map(k => `<option value="${k.key}">${esc(k.label)}</option>`).join("");
    const coh = Number(this.actor.system.derived?.cohesion) || 0;
    const pick = await foundry.applications.api.DialogV2.prompt({
      window: { title: `Подвиг — ${p.name}` },
      classes: ["warhammer-dbc", "wh-holo"],
      content: `<div class="wh-attack-form sq-cmd-form">
        <div class="sq-cmd-hint">Присутствие активируется само; Короткая Команда — свободным действием. Ранг Command: +${rank}.</div>
        <div class="atk-dlg-row"><label>Характеристика:</label><select id="sq-char">${charOpts}</select></div>
        <div class="atk-dlg-row"><label>Команда:</label><select id="sq-kind">${shortOpts}</select></div>
        <div class="atk-dlg-row"><label>Вид тестов (Общая):</label><select id="sq-general">${gen}</select></div>
        <div class="atk-dlg-row"><label>Доп. модификатор:</label><input id="sq-mod" type="number" value="0"/></div></div>`,
      ok: { label: "Бросок!", icon: "fas fa-dice-d10", callback: (event, button) => ({
        char: button.form.querySelector("#sq-char")?.value || "fel",
        shortKey: button.form.querySelector("#sq-kind")?.value || "inspire",
        testKind: button.form.querySelector("#sq-general")?.value || "attack",
        mod: parseInt(button.form.querySelector("#sq-mod")?.value) || 0 }) }
    }).catch(() => null);
    if (!pick) return;
    if (key !== "coordinator") await this.actor.update({ "system.presence.active": true });
    const base = Number(ch[pick.char]?.total) || 0;
    const threshold = base + rank + cohesionBonus(coh, key === "coordinator") + pick.mod;
    return this._executeCommand("short", key, threshold,
      { shortKey: pick.shortKey, testKind: pick.testKind, mod: pick.mod, free: true });
  }

  /** Героический Конец: Command(W)+0 vs Intimidate(W)+0 того, кто вывел из боя. */
  async _heroicRoll() {
    const cmd = this._postData("commander").filled ? this._postData("commander") : this._postData("leader");
    if (!cmd.filled) return ui.notifications.warn("Героический Конец совершает Командир или Лидер — Координатору он недоступен.");
    // «Когда Командир или Лидер умирает… все ещё раздавая Командное Присутствие».
    if (!this.actor.system.presence?.active)
      return ui.notifications.warn("Героический Конец — только если командир ещё раздаёт Командное Присутствие: сейчас оно не активно.");

    // Command(W): ранговый бонус навыка ложится на Волю вместо Товарищества.
    const cmdW = (cmd.wp ?? 0) + ((cmd.command ?? -20) - (cmd.fel ?? 0));

    const content = `<div class="wh-attack-form sq-cmd-form">
      <div class="atk-dlg-header"><span class="atk-weapon-name">Героический Конец</span><span class="atk-weapon-class">${esc(cmd.name)}</span></div>
      <div class="sq-cmd-hint">Command(W)+0 против Intimidate(W)+0 того, кто вывел командира из боя.</div>
      <div class="atk-dlg-row"><label>Command(W):</label><input id="sq-base" type="number" value="${cmdW}"/></div>
      <div class="atk-dlg-row"><label>Intimidate(W) врага:</label><input id="sq-enemy" type="number" value="30"/></div>
    </div>`;

    return foundry.applications.api.DialogV2.wait({
      window: { title: `Героический Конец: ${this.actor.name}` },
      classes: ["warhammer-dbc", "wh-holo", "wh-attack-dialog", "sq-cmd-dialog"],
      position: { width: 400 },
      content,
      buttons: [
        {
          action: "roll", label: "Бросок!", icon: "fas fa-dice-d10", default: true,
          callback: async (event, button) => {
            const form = button.form;
            const t1 = parseInt(form.querySelector("#sq-base").value) || 0;
            const t2 = parseInt(form.querySelector("#sq-enemy").value) || 0;
            const r1 = await new Roll("1d100").evaluate();
            const r2 = await new Roll("1d100").evaluate();
            const crit = resolveTest({ actor: this.actor, kind: "skill", skill: "command" }).crit;
            const ok1 = testOutcome(r1.total, t1, { crit }).success, ok2 = testOutcome(r2.total, t2).success;
            const d1 = ok1 ? testOutcome(r1.total, t1, { crit }).deg : 0;
            const d2 = ok2 ? testOutcome(r2.total, t2).deg : 0;
            const wins = ok1 && (!ok2 || d1 > d2);
            const critLine = critLineHtml(criticalOutcome(r1.total, crit));

            // 5+ Успехов — «ещё и Короткая Команда как Подвигом (только через W)».
            if (wins && d1 >= 5) setTimeout(() => this._featRoll({ forceChar: "wp", rollerKey: cmd.key }), 0);
            if (!wins) await this.actor.update({
              "system.presence.active": false, "system.shortCommand.active": false,
              "system.detailCommand.active": false
            });

            // Встречный тест: у каждой стороны своя строка «Порог → бросок»,
            // поэтому обе идут своими строками, а не общим Порогом.
            await postTestCard(this.actor, testCardHtml({
              classes: "sq-chat",
              icon: rollIcon("skull", "#ff8a8a"),
              title: `Героический Конец — ${esc(cmd.name)}`,
              lines: [
                `<div class="roll-threshold">Command(W) <b>${t1}</b> → <b>${r1.total}</b>${ok1 ? ` (${d1} ${_degWord(d1)})` : " — провал"}</div>`,
                critLine,
                `<div class="roll-threshold">Intimidate(W) врага <b>${t2}</b> → <b>${r2.total}</b>${ok2 ? ` (${d2} ${_degWord(d2)})` : " — провал"}</div>`
              ],
              outcome: wins
                ? outcomeHtml(true, `Командование держится ещё ${d1} Раунд(ов)${d1 >= 5 ? " — и он отдаёт Короткую Команду как Подвигом (через W)" : ""}`)
                : outcomeHtml(false, "Командование потеряно немедленно")
            }), { rolls: [r1, r2] });
          }
        },
        { action: "cancel", label: "Отмена" }
      ]
    });
  }

  // ── Мораль участников ─────────────────────────────────────────────────────

  /**
   * Тест участника: Морали (W+0) или Сломленного Отряда (W+0, «считающийся
   * как тест Морали»). Оба — через общий бросок Морали (rules/morale-test.mjs):
   * бонусы и перебросы правил с областью «morale» доходят и сюда. Слаженность
   * в Сломленный Отряд НЕ входит — книга даёт ровно W+0 (раньше прибавлялась).
   */
  async _memberTest(id, kind) {
    const raw = (this.actor.system.members || []).find(m => m.id === id);
    if (!raw) return;
    const m = this._memberData(raw);
    if (m.wp == null) return ui.notifications.warn(`У «${m.name}» нет Воли — тест невозможен.`);

    if (kind === "broken" && !this.actor.system.derived?.broken)
      return ui.notifications.warn("Тест Сломленного Отряда проходят только при отрицательной Слаженности.");

    const doc = this._resolve(raw.uuid);
    const { eff: target, parts, rv, rolls, rerollNote, success: ok, deg } = await rollMoraleTest(doc, m.wp);
    const crit = criticalOutcome(rv, resolveTest({ actor: doc, kind: "skill", char: "wp", morale: true }).crit);
    const critHit = ok ? crit.success : crit.failure;

    // Провал теста Морали — а Сломленный Отряд тоже тест Морали — снимает с
    // подчинённого все преимущества Командования.
    if (!ok) {
      const members = foundry.utils.deepClone(this.actor.system.members || []);
      const t = members.find(x => x.id === id); if (t) t.moraleLost = true;
      await this.actor.update({ "system.members": members });
    }

    const outcome = kind === "morale"
      ? (ok ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}, Командование сохранено</span>`
            : `<span class="roll-failure">Провал — теряет все преимущества Командования; следующий Раунд доступны только «Укрепление Морали» и «Храбрость»</span>`)
      : (ok ? (deg >= 5 || critHit
            ? `<span class="roll-success">Успех на ${deg} ${_degWord(deg)} — до конца боя эти тесты проходятся автоматически</span>`
            : `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}, боец держит строй</span>`)
            : (critHit
            ? `<span class="roll-failure">Критический провал — самосохранение до конца боя или сцены; преимущества Командования потеряны</span>`
            : `<span class="roll-failure">Провал — в свой Ход действует из мотивов самосохранения (укрытие, отход, сдача); преимущества Командования потеряны</span>`));

    await postTestCard(this.actor, testCardHtml({
      classes: "sq-chat",
      icon: rollIcon(kind === "morale" ? "heart" : "warn", ok ? "#4dffa6" : "#ff8a8a"),
      title: `${kind === "morale" ? "Тест Морали" : "Сломленный Отряд"} — ${esc(m.name)}`,
      threshold: rollStatLine({ label: "W", base: m.wp, parts, threshold: target, rv }),
      rerollNote,
      outcome,
      sections: [kind === "broken" ? `<div class="sq-chat-note">Если боец под Запугиванием своего Лидера или Командира и набрал Провалов не больше, чем тот Успехов на Intimidate, тест считается пройденным.</div>` : ""]
    }), { rolls });
  }

  /** Ручная отметка «потерял Командование» у участника. */
  async _toggleMoraleFlag(id) {
    const members = foundry.utils.deepClone(this.actor.system.members || []);
    const m = members.find(x => x.id === id); if (!m) return;
    m.moraleLost = !m.moraleLost;
    await this.actor.update({ "system.members": members });
  }

  /** Снять отметки потери Командования со всего отряда (новый Раунд/бой). */
  async _resetMoraleFlags() {
    const members = foundry.utils.deepClone(this.actor.system.members || []);
    members.forEach(m => { m.moraleLost = false; });
    await this.actor.update({ "system.members": members });
  }
}

/**
 * Актор, занимающий пост или стоящий в составе Отряда (по uuid актора или его
 * токена). Нужен, чтобы перерисовать открытый лист Отряда, когда меняется не
 * сам Отряд, а его командир — например, тот запел Боевую Песнь (task-371e).
 */
export function squadReferencesActor(squadSystem, actor) {
  if (!squadSystem || !actor) return false;
  const uuids = new Set([actor.uuid, ...(actor.getActiveTokens?.(false, true) ?? []).map(t => t?.uuid)].filter(Boolean));
  if (!uuids.size) return false;
  const posts = Object.values(squadSystem.posts || {});
  return [...posts, ...(squadSystem.members || [])].some(p => p?.uuid && uuids.has(p.uuid));
}

// Флаги команд (Боевая Песнь и т.п.) живут на командире, а не на Отряде —
// открытый лист Отряда сам об этом не узнаёт и держит устаревший чип «Песня».
globalThis.Hooks?.on?.("updateActor", (actor) => {
  for (const app of globalThis.foundry?.applications?.instances?.values?.() ?? []) {
    if (!(app instanceof WarhammerSquadSheet) || !app.rendered || app.actor === actor) continue;
    if (squadReferencesActor(app.actor?.system, actor)) app.render();
  }
});
