// module/combat/nooscan-detect.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Засечь КОНКРЕТНОЕ чужое Техночудо (справка Аудита «Ноосферное Сканирование»,
//  часть 2, п.4, 6–8; core стр. 368, 384, 148).
//
//  Книга: «Раз в Раунд, при активации зашифрованного Техночуда на той же
//  местности … тест Tech-Use(P)+0 и при Успехе засечь это Техночудо».
//
//  - Карточка активации (sheets/tabs/tech.mjs::activateTechMiracle) несёт блок
//    nooscanCardSection с кнопкой «📡 Засечь»: кто активировал, какое чудо,
//    Инфо Шёпот X активатора, Успехи его Цифрового Призрака, открытый канал.
//  - Нажал подключённый персонаж (не сам техножрец) → performNooscanDetect:
//    действующее Сканирование (метка с Успехами) засекает без броска; иначе
//    тест — раз в Раунд, общая метка с кнопкой листа; Инфо Бдение —
//    Преимущество; Проблеск Всеведенья — переброс за 1 ⚙.
//  - Засёк: знает чудо или держит Инфо Бдение — понимает его; иначе — «засечено
//    Техночудо (дисциплина)», Декомпиляция за 1 ⚙ раскрывает.
//  - Засёк и знает Инфо Парирование — кнопка в карточке: Реакция, встречный
//    Tech-Use(I) vss Tech-Use(I) (performInfoParry). Победа отменяет чудо:
//    ⚡ активатору возвращается («тратит цены активации [⚙], но не [⚡]»),
//    Процесс снимается; Инфо Пиявка уводит 1 (на 5+ — 2) ⚙. Омнимнезис —
//    переброс своего броска за 1 ⚙ (стр. 106: «любой встречный тест I против
//    чужого техночуда»).
// ════════════════════════════════════════════════════════════════════════════

import { postTestCard, rollStatLine, outcomeHtml } from "../helpers/test-card.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { TECH_DISCIPLINES } from "../constants/disciplines.mjs";
import { esc, _degWord } from "../helpers/utils.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { resolveOpposed } from "../rules/test-kind.mjs";
import { markUnseenDetectedUntilNextTurn } from "../rules/unseen-attack.mjs";
import {
  NOOSCAN_ROUND_FLAG, nooscanRoundKey, nooscanBlockReason, nooscanSkillTotal, nooscanDetectedDeg, nooscanResolve,
  hasActiveInfoVigil, hasInfoParry, hasInfoLeech, knowsMiracle, infoLeechAmount
} from "../rules/noosphere-scan.mjs";
import { hasGlimpseOfOmniscience, hasOmnimnesis, hasDecompile, COGNITION_REROLL_COST, DECOMPILE_COST } from "../rules/technomystic-talents.mjs";
import { hasDigitalGhost } from "../rules/malagra-talents.mjs";
import { skillTotalWith } from "./mech1-rolls.mjs";
import { spendReaction } from "./action-economy.mjs";
import { writeToTarget } from "./gm-relay.mjs";

const NS = "warhammer-dbc";
const num = v => Number(v) || 0;
const small = html => `<div class="roll-threshold" style="font-size:0.85em;">${html}</div>`;

/**
 * Блок карточки активации: кнопка «Засечь» и всё, что нужно обработчику.
 * Чистая функция (тест — test/combat/nooscan-detect.test.mjs).
 */
export function nooscanCardSection({ activatorUuid = "", itemId = "", itemName = "", discipline = "", whisper = 0, ghost = 0,
  open = false, energySpent = 0, fatigueSpent = 0, activationId = "" } = {}) {
  const lines = [];
  if (open) lines.push("Открытый канал: засекается Ноосферным Сканированием автоматически, без теста.");
  if (!open && num(whisper) > 0) lines.push(`Инфо Шёпот: чтобы засечь, нужно на <b>${num(whisper)}</b> Успех(а) больше (${num(whisper) + 1}+).`);
  if (!open && num(ghost) > 0) lines.push(`Цифровой Призрак: <b>−${num(ghost)}</b> Успех(а) засекающему.`);
  return `<div class="roll-threshold wh-nooscan-section">
    <button class="wh-nooscan-detect-btn" type="button" data-activator-uuid="${esc(activatorUuid)}" data-item-id="${esc(itemId)}"
      data-item-name="${esc(itemName)}" data-discipline="${esc(discipline)}" data-whisper="${num(whisper)}" data-ghost="${num(ghost)}"
      data-open="${open ? 1 : 0}" data-energy="${num(energySpent)}" data-fatigue="${num(fatigueSpent)}" data-activation-id="${esc(activationId)}"
      title="Подключённый к Ноосфере персонаж (не сам техножрец): Tech-Use(P)+0, раз в Раунд">📡 Засечь (Ноосферное Сканирование)</button>
    ${lines.map(small).join("")}
  </div>`;
}

/**
 * Цифровой Призрак (стр. 148): при действии, засекаемом Сканированием, Малагра
 * бросает Stealth(P)+0 — Успехи вычитаются у засекающего. Бросок идёт сам в
 * карточку активации (меньше ручного счёта, чем отдельная кнопка).
 * @returns {Promise<{ghost:number, roll:Roll|null, line:string}>}
 */
export async function rollDigitalGhostForMiracle(actor) {
  if (!hasDigitalGhost(actor)) return { ghost: 0, roll: null, line: "" };
  const base = skillTotalWith(actor, { skill: "stealth", char: "per" }) ?? 0;
  const rm = collectTestMods(actor, { kind: "skill", skill: "stealth", char: "per" });
  const threshold = base + rm.total;
  const roll = await new Roll("1d100").evaluate();
  const out = testOutcome(roll.total, threshold);
  const ghost = out.success ? out.deg : 0;
  return {
    ghost, roll,
    line: `👻 Цифровой Призрак: Stealth(P) ${roll.total} при Пороге ${threshold} — ${out.success
      ? `${out.deg} ${_degWord(out.deg)}, засекающий теряет столько же` : "провал, Сканированию не мешает"}.`
  };
}

/** Тест Сканирования (Tech-Use(P)+0) без окна: Преимущество Инфо Бдения, переброс Проблеска. */
async function rollNooscan(actor) {
  const base = nooscanSkillTotal(actor);
  const rm = collectTestMods(actor, { kind: "skill", skill: "techUse", char: "per", noosphere: true, nooscan: true });
  const threshold = base + rm.total;
  const vigil = hasActiveInfoVigil(actor);
  const rolls = [];
  const throwOnce = async () => {
    const a = await new Roll("1d100").evaluate(); rolls.push(a);
    if (!vigil) return a.total;
    const b = await new Roll("1d100").evaluate(); rolls.push(b);
    return Math.min(a.total, b.total);
  };
  let rv = await throwOnce();
  let out = testOutcome(rv, threshold);
  const notes = vigil ? ["Инфо Бдение: Преимущество"] : [];
  const cog = num(actor.system?.cognition?.value);
  if (!out.success && hasGlimpseOfOmniscience(actor) && cog >= COGNITION_REROLL_COST) {
    const again = await foundry.applications.api.DialogV2.confirm({
      window: { title: `Проблеск Всеведенья — ${actor.name}` },
      content: `<p>Ноосферное Сканирование провалено (${rv} при Пороге ${threshold}). Потратить <b>${COGNITION_REROLL_COST} ⚙</b> (есть ${cog}) и перебросить?</p>`,
      yes: { label: `Перебросить (−${COGNITION_REROLL_COST} ⚙)` }, no: { label: "Нет" }, rejectClose: false
    });
    if (again) {
      await actor.update({ "system.cognition.value": cog - COGNITION_REROLL_COST });
      const prev = rv;
      rv = await throwOnce();
      out = testOutcome(rv, threshold);
      notes.push(`Проблеск Всеведенья: −${COGNITION_REROLL_COST} ⚙, переброс ${prev} → ${rv}`);
    }
  }
  return { ...out, rv, threshold, base, parts: rm.parts, rolls, notes };
}

/**
 * Кнопка «📡 Засечь» в карточке чужого Техночуда.
 * @param {Actor} actor засекающий
 * @param {{activatorUuid:string, itemId?:string, itemName:string, discipline?:string, whisper?:number, ghost?:number, open?:boolean, energy?:number}} d
 */
export async function performNooscanDetect(actor, d = {}) {
  if (!actor) return null;
  if (!actor.system?.noosphereConnected) return ui.notifications?.warn("Ноосферное Сканирование: вы не подключены к Ноосфере (тумблер на вкладке ТЕХ).");
  if (d.activatorUuid && actor.uuid === d.activatorUuid) return ui.notifications?.info("Своё Техночудо засекать не нужно.");
  const activator = d.activatorUuid ? await fromUuid(d.activatorUuid).catch(() => null) : null;
  const disc = TECH_DISCIPLINES[d.discipline]?.label ?? "";
  const whisper = num(d.whisper), ghost = num(d.ghost);
  const title = `📡 Засечь «${esc(d.itemName)}» — ${esc(actor.name)}`;
  const lines = [];
  let res, threshold = null, rolls = [], how;

  const activeDeg = nooscanDetectedDeg(actor);
  if (d.open) {
    res = { detected: true, effective: 1, needed: 1 };
    how = "Открытый канал — засечено без теста.";
  } else if (activeDeg > 0) {
    res = nooscanResolve({ success: true, deg: activeDeg, whisper, ghost });
    how = `Действующее Сканирование: <b>${activeDeg}</b> ${_degWord(activeDeg)} — без нового теста.`;
  } else {
    const combat = game.combat?.started ? game.combat : null;
    const blocked = nooscanBlockReason(actor, combat);
    if (blocked) return ui.notifications?.warn(`Ноосферное Сканирование: ${blocked}`);
    const r = await rollNooscan(actor);
    if (combat) await actor.setFlag(NS, NOOSCAN_ROUND_FLAG, nooscanRoundKey(combat));
    if (r.success) await markUnseenDetectedUntilNextTurn(actor, r.deg, { nooscan: true });
    rolls = r.rolls;
    threshold = rollStatLine({ label: "Tech-Use(P)", base: r.base, parts: r.parts, threshold: r.threshold, rv: r.rv });
    lines.push(...r.notes);
    how = `${r.success ? "Успех" : "Провал"} — ${r.deg} ${_degWord(r.deg)}${r.success ? ". Сканирование держится до начала следующего Хода." : "."}`;
    res = nooscanResolve({ success: r.success, deg: r.deg, whisper, ghost });
  }
  lines.unshift(how);
  if (!d.open && (whisper || ghost)) {
    lines.push(`Нужно Успехов: ${res.needed}${whisper ? ` (Инфо Шёпот ${whisper})` : ""}; в зачёт: ${res.effective}${ghost ? ` (Цифровой Призрак −${ghost})` : ""}.`);
  }

  const sections = [];
  if (res.detected) {
    const understands = knowsMiracle(actor, d.itemName) || hasActiveInfoVigil(actor);
    let reveal = understands;
    if (!understands && hasDecompile(actor)) {
      const cog = num(actor.system?.cognition?.value);
      if (cog >= DECOMPILE_COST) {
        reveal = await foundry.applications.api.DialogV2.confirm({
          window: { title: `Декомпиляция — ${actor.name}` },
          content: `<p>Засечено незнакомое Техночудо. Потратить <b>${DECOMPILE_COST} ⚙</b> (есть ${cog}), чтобы понять его, как будто знаете его сами?</p>`,
          yes: { label: `Распознать (−${DECOMPILE_COST} ⚙)` }, no: { label: "Нет" }, rejectClose: false
        });
        if (reveal) {
          await actor.update({ "system.cognition.value": cog - DECOMPILE_COST });
          lines.push(`Декомпиляция: −${DECOMPILE_COST} ⚙.`);
        }
      }
    }
    lines.push(reveal
      ? `Понято: <b>«${esc(d.itemName)}»</b>${activator ? ` — ${esc(activator.name)}` : ""}${knowsMiracle(actor, d.itemName) ? " (знает это чудо сам)" : hasActiveInfoVigil(actor) ? " (Инфо Бдение)" : ""}.`
      : `Засечено Техночудо${disc ? ` (${esc(disc)})` : ""}${activator ? ` — ${esc(activator.name)}` : ""}: природа неясна, но атаку распознать можно.`);
    lines.push("Незримую атаку этого чуда можно Избегать.");
    if (hasInfoParry(actor) && activator) {
      sections.push(`<div class="roll-threshold"><button class="wh-info-parry-btn" type="button" data-activator-uuid="${esc(d.activatorUuid)}"
        data-item-id="${esc(d.itemId ?? "")}" data-item-name="${esc(d.itemName)}" data-energy="${num(d.energy)}"
        data-fatigue="${num(d.fatigue)}" data-activation-id="${esc(d.activationId ?? "")}" data-detector-uuid="${esc(actor.uuid)}"
        title="Реакция: Tech-Use(I)+0 vss Tech-Use(I)+0 — победа отменяет чудо">🛡 Инфо Парирование</button></div>`);
    }
  }

  await postTestCard(actor, {
    icon: rollIcon("target"), title, threshold: threshold ?? "",
    lines: lines.map(small),
    outcome: outcomeHtml(res.detected, res.detected ? "Техночудо засечено" : "Не засечено — код скрыт в зашифрованном канале"),
    sections
  }, { rolls });
  return res;
}

/** Отменённые Инфо Парированием активации (метка активатора, пишет ГМ-релей). */
export const PARRIED_FLAG = "parriedActivations";
export const parriedActivations = actor => {
  const v = actor?.getFlag?.(NS, PARRIED_FLAG);
  return Array.isArray(v) ? v : [];
};

/** Порог Tech-Use(I)+0 стороны встречного теста Инфо Парирования. */
function parryThreshold(actor) {
  const base = actor?.system?.skills?.techUse?.total ?? (num(actor?.system?.characteristics?.int?.total) - 20);
  const rm = collectTestMods(actor, { kind: "skill", skill: "techUse", char: "int" });
  return { base: num(base), threshold: num(base) + rm.total, parts: rm.parts };
}

/**
 * Инфо Парирование (стр. 384): Реакция на засечённое чужое Техночудо.
 * @param {Actor} actor парирующий
 * @param {{activatorUuid:string, itemId?:string, itemName:string, energy?:number}} d
 */
export async function performInfoParry(actor, d = {}) {
  if (!actor) return null;
  if (!hasInfoParry(actor)) return ui.notifications?.warn(`${actor.name}: нет Техночуда Инфо Парирование.`);
  if (!actor.system?.noosphereConnected) return ui.notifications?.warn("Инфо Парирование: вы не подключены к Ноосфере.");
  const activator = d.activatorUuid ? await fromUuid(d.activatorUuid).catch(() => null) : null;
  if (!activator) return ui.notifications?.warn("Инфо Парирование: техножрец, активировавший чудо, не найден.");
  if (activator.uuid === actor.uuid) return ui.notifications?.info("Своё чудо парировать нельзя.");
  // Книга: «Реакция на засеченное Ноосферным Сканированием чужое Техночудо» — только тем, кто засёк.
  if (d.detectorUuid && d.detectorUuid !== actor.uuid) return ui.notifications?.warn("Инфо Парирование: это чудо засекли не вы — сперва «📡 Засечь».");
  if (d.activationId && parriedActivations(activator).includes(d.activationId)) return ui.notifications?.info("Это Техночудо уже отменено.");
  if (!(await spendReaction(actor))) return ui.notifications?.warn(`${actor.name}: Реакций не осталось — Инфо Парирование недоступно.`);

  const mine = parryThreshold(actor), theirs = parryThreshold(activator);
  const rolls = [];
  const r1 = await new Roll("1d100").evaluate(); rolls.push(r1);
  const r2 = await new Roll("1d100").evaluate(); rolls.push(r2);
  let myRv = r1.total;
  const theirsOut = { ...testOutcome(r2.total, theirs.threshold), threshold: theirs.threshold };
  let mineOut = { ...testOutcome(myRv, mine.threshold), threshold: mine.threshold };
  let result = resolveOpposed(mineOut, theirsOut, { safe: true });
  const lines = [];
  const cog = num(actor.system?.cognition?.value);
  if (result.winner !== "mine" && hasOmnimnesis(actor) && cog >= COGNITION_REROLL_COST) {
    const again = await foundry.applications.api.DialogV2.confirm({
      window: { title: `Омнимнезис — ${actor.name}` },
      content: `<p>Инфо Парирование не прошло (${myRv} при Пороге ${mine.threshold} против ${r2.total} при ${theirs.threshold}). Потратить <b>${COGNITION_REROLL_COST} ⚙</b> и перебросить свой тест?</p>`,
      yes: { label: `Перебросить (−${COGNITION_REROLL_COST} ⚙)` }, no: { label: "Нет" }, rejectClose: false
    });
    if (again) {
      await actor.update({ "system.cognition.value": cog - COGNITION_REROLL_COST });
      const r3 = await new Roll("1d100").evaluate(); rolls.push(r3);
      lines.push(`Омнимнезис: −${COGNITION_REROLL_COST} ⚙, переброс ${myRv} → ${r3.total}.`);
      myRv = r3.total;
      mineOut = { ...testOutcome(myRv, mine.threshold), threshold: mine.threshold };
      result = resolveOpposed(mineOut, theirsOut, { safe: true });
    }
  }
  lines.unshift(`${esc(activator.name)}: Tech-Use(I) ${r2.total} при Пороге ${theirs.threshold} — ${theirsOut.success ? "Успех" : "Провал"}, ${theirsOut.deg} ${_degWord(theirsOut.deg)}.`);

  const won = result.winner === "mine";
  if (won) {
    const energy = Math.max(0, Math.floor(num(d.energy)));
    const leech = hasInfoLeech(actor) ? infoLeechAmount(result.margin) : 0;
    const before = num(activator.system?.cognition?.value);
    const fatigue = Math.max(0, Math.floor(num(d.fatigue)));
    const ok = await writeToTarget(activator, { kind: "infoParryCancel", refundEnergy: energy, refundFatigue: fatigue, leech,
      itemId: d.itemId || "", activationId: d.activationId || "" }, actor);
    lines.push(`«${esc(d.itemName)}» отменено: цена в ⚙ потрачена${energy ? `, ⚡ ${energy} возвращены` : ""}${fatigue ? `, Усталость −${fatigue}` : ""}${d.itemId ? ", чудо погашено" : ""}. Урон и эффект не применять.`);
    if (leech && ok) {
      // Сразу — сколько у цели есть; недостающее парирующий получит, когда цель заплатит (Мастеру).
      const got = Math.min(leech, before);
      const max = num(actor.system?.cognition?.max);
      const now = num(actor.system?.cognition?.value);
      if (got) await actor.update({ "system.cognition.value": max > 0 ? Math.min(max, now + got) : now + got });
      lines.push(`🩸 Инфо Пиявка: ${esc(activator.name)} −${got} ⚙, ${esc(actor.name)} +${got} ⚙.`);
      if (before < leech) lines.push(`Не хватило ${leech - before} ⚙ — ${esc(activator.name)} тратит недостающее Процессом в начале своего Хода, и тогда ${esc(actor.name)} получает их (Мастеру).`);
    }
    if (!ok) lines.push("Мастера нет в игре — вернуть ⚡ и снять Процесс у активатора некому, сделайте вручную.");
  }

  await postTestCard(actor, {
    icon: rollIcon("shield", "#8fd0ff"), title: `🛡 Инфо Парирование «${esc(d.itemName)}» — ${esc(actor.name)}`,
    threshold: rollStatLine({ label: "Tech-Use(I) vss", base: mine.base, parts: mine.parts, threshold: mine.threshold, rv: myRv }),
    lines: lines.map(small),
    outcome: outcomeHtml(won, won ? `Чудо отменено — разница ${result.margin} ${_degWord(result.margin)}`
      : result.winner === null ? "Ничья — решает Мастер" : "Чудо прорвалось — код не остановлен")
  }, { rolls });
  return { won, margin: result.margin };
}
