// module/combat/psy-phen-fx.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Эффекты Психических Феноменов и Варп-Прорывов кнопками (книга стр. 292,
//  core-5 п.6). Раньше — только текст в карточке манифестации (кроме Порчи
//  Варп-Шока). Кнопка делает ровно то, что сказано в строке таблицы; тесты
//  «или …» цели проходят сами, кнопка «выделенным» применяется к выделенным
//  токенам (тем, кто провалил). Состояния псайкера — пилюлями крит-эффектов
//  (combat/crit-effect-parser.mjs), урон в Характеристику — общей кнопкой
//  (combat/char-damage-button.mjs). Обработчик .wh-psyfx-btn — module/hooks.mjs.
//
//  Демонический дар «игнорирует негативные эффекты собственных Феноменов (но
//  не Прорывов)» — у Феномена кнопки на самого псайкера ему не выдаются.
//
//  Те же кнопки несёт карточка ритуала (core-8 п.1.3, apps/ritual-cast.mjs):
//  Феномен/Прорыв провала, строки Отвращения Варпа (rules/ritual-consequences.mjs::
//  aversionFx) и Порча Цены. Для них у записей есть необязательные поля:
//    cor    — cap (потолок «до максимума в N», у кого не ниже — ничего),
//             eligibleMax («с Cor 1-N»), warprod (Варпоотвод: два броска, меньший),
//             source (заголовок карточки);
//    damage — pen, damageType, warp, ignoreShield, rollLocation (место попадания
//             броском, а не Торс), name (подпись источника урона);
//    любая  — text (подпись кнопки вместо стандартной).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { critPillsHtml, applyCritEffectPill } from "./crit-effect-parser.mjs";
import { charDamageButtonHtml } from "./char-damage-button.mjs";
import { cappedCorruptionGain } from "../rules/ritual-consequences.mjs";
import { corruptionSaturated } from "../rules/corruption-thresholds.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { psiAmplifier } from "../rules/psyker.mjs";

const NS = "warhammer-dbc";
export const NO_MANIFEST_FLAG = "noManifestUntil";

// who: "self" — псайкер; "selected" — выделенные токены (провалившие тест строки).
const FX = {
  // ── Феномены ──
  "Демоническая Маска": [{ kind: "cor", formula: "1", who: "self" }],
  "Призраки Варпа":     [{ kind: "fear", rating: 1 }],
  "Фурии":              [{ kind: "damage", formula: "1d10", who: "self", label: "1d10 I (Warp Weapon) в Торс" }, { kind: "fear", rating: 2, self: true }],
  "Тень Варпа":         [{ kind: "cor", formula: "1d5", who: "selected" }],
  "Варп-Безумие":       [{ kind: "rage", who: "selected" }, { kind: "cor", formula: "1d5", who: "selected" }],
  // ── Прорывы ──
  "Бормотание":         [{ kind: "cond", key: "stunned", formula: "1d5", who: "self", note: "если провалил W+0" }],
  "Варп-Ожог":          [{ kind: "cond", key: "stunned", formula: "1d5", who: "self" }],
  "Ударная Волна":      [{ kind: "cond", key: "unconscious", formula: "1d5", who: "self" }, { kind: "cond", key: "stunned", formula: "1", who: "selected", note: "провалившие W+10" }],
  "Духовное Иссушение":       [{ kind: "noManifest", seconds: 3600, who: "self" }, { kind: "cor", formula: "2d5", who: "self" }],
  "Утечка Времени":     [{ kind: "charDmg", formula: "1d10+1", keys: ["t", "int"], who: "self" }],
  "Шёпот Варпа":        [{ kind: "cor", formula: "1d5", who: "selected" }, { kind: "charDmg", formula: "1d5+5", keys: ["wp"], who: "self" }],
  "Разрыв Завесы":      [{ kind: "fear", rating: 2 }],
  "Аннигиляция":        [{ kind: "test", char: "wp", mod: -30, perBpr: 5, label: "Аннигиляция", who: "self" }]
};

/**
 * Эффекты строки таблицы. peril — это Прорыв (не Феномен); daemonicNature —
 * Природа Дара «Демонический»: у Феномена эффекты на себя отбрасываются.
 */
export function phenFxFor(label, { peril = false, daemonicNature = false } = {}) {
  // Насыщение Порчей (core-10 п.8): Порча этих кнопок — «от Феноменов/Прорывов».
  const list = (FX[label] ?? []).map(f => (f.kind === "cor" ? { ...f, satSource: peril ? "peril" : "phenomenon" } : f));
  const onSelf = f => f.who === "self" || f.self;
  if (!peril && daemonicNature) return list.filter(f => !onSelf(f)).map(f => ({ ...f }));
  return list.map(f => ({ ...f }));
}

/** Кнопки эффектов для карточки. actorUuid — псайкер. */
export function phenFxHtml(fxList, actorUuid, { selfWord = "псайкеру" } = {}) {
  if (!fxList?.length) return "";
  const parts = [];
  for (const f of fxList) {
    if (f.kind === "cond" && f.who === "self") { parts.push(critPillsHtml([{ key: f.key, formula: f.formula }], actorUuid)); continue; }
    if (f.kind === "charDmg") { parts.push(charDamageButtonHtml({ formula: f.formula, keys: f.keys }, { actorUuid, source: "Варп-Прорыв" })); continue; }
    const label = f.text || ({
      cor: `☠ +${f.formula} Порчи ${f.who === "selected" ? "выделенным" : selfWord}`.trim(),
      fear: `😱 Тест Страха (${f.rating}) ${f.self ? selfWord : "выделенным"}`,
      damage: `🩸 ${f.label || f.formula}`,
      rage: "😡 Ярость выделенным (1 Раунд)",
      noManifest: "⛔ Запрет манифестации на 1 час",
      test: `🎲 Тест ${f.label}: W${f.mod}+${f.perBpr}×бPR`,
      cond: `Оглушение выделенным ${f.formula ?? ""} Р.`
    }[f.kind] ?? f.kind);
    const note = f.note ? ` <i>(${esc(f.note)})</i>` : "";
    parts.push(`<button type="button" class="wh-psyfx-btn" data-actor-uuid="${esc(actorUuid)}" data-fx="${esc(JSON.stringify(f))}">${esc(label)}${note}</button>`);
  }
  const html = parts.filter(Boolean).join("");
  return html ? `<div class="wh-crit-pills wh-psyfx">${html}</div>` : "";
}

/**
 * Пси-фильтр (Best.Q Пси-Усилителя, «+20 ко всем тестам варп-феноменов и прорывов, если
 * персонаж является их источником»): напоминание под строкой таблицы, где он проходит тест.
 * В кнопки его тестов (runPhenFx) +20 входит само, тесты с листа игрок бросает с прибавкой.
 */
export function psiFilterNote(psyker, entry) {
  const { filter, label } = psiAmplifier(psyker);
  const tested = /тест /i.test(entry.text) && !entry.text.includes("кроме псайкера");
  return filter && tested ? `<div class="roll-threshold" style="font-size:0.85em;">Пси-фильтр, ${esc(label)}: ${esc(psyker.name)} проходит этот тест с +${filter}.</div>` : "";
}

/** Под выпавшей строкой таблицы: кнопки эффектов и Пси-фильтр. */
export const phenCardFx = (psyker, entry, options) => phenFxHtml(phenFxFor(entry.label, options), psyker.uuid) + psiFilterNote(psyker, entry);

/** Запрет манифестации (Духовное Иссушение) ещё действует. */
export function noManifestBlocks(actor, worldTime = globalThis.game?.time?.worldTime ?? 0) {
  const until = Number(actor?.getFlag?.(NS, NO_MANIFEST_FLAG)) || 0;
  return until > Number(worldTime);
}

async function card(actor, title, line) {
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">${esc(title)} — ${esc(actor.name)}</div><div class="roll-threshold">${line}</div></div>` });
}

async function addCorruption(actor, formula, { cap = 0, eligibleMax = 0, warprod = false, source = "", satSource = "" } = {}) {
  const cur = Number(actor.system?.corruption?.value) || 0;
  const title = source || "Порча Варпа";
  // Насыщение (стр. 439, core-10 п.8): с Cor 90 нет Порчи от Феноменов, Прорывов и Отвращения Варпа.
  if (corruptionSaturated({ cor: cur, alignment: actor.system?.alignment, source: satSource })) {
    await card(actor, title, `Насыщение Порчей: Cor ${cur} — от Феноменов, Прорывов и Отвращения Варпа Порча больше не прибавляется.`);
    return;
  }
  if (cappedCorruptionGain(cur, 1, { cap, eligibleMax }) === 0 && (cap || eligibleMax)) {
    await card(actor, title, `Порча ${cur} — ${cap ? `не ниже предела ${cap}` : `выше ${eligibleMax}`}, ничего не прибавляется.`);
    return;
  }
  const r = await new Roll(String(formula)).evaluate();
  let rolled = r.total;
  let note = "";
  if (warprod) {
    const r2 = await new Roll(String(formula)).evaluate();
    rolled = Math.min(r.total, r2.total);
    note = ` (Варпоотвод: ${r.total} / ${r2.total})`;
  }
  const gain = cappedCorruptionGain(cur, rolled, { cap, eligibleMax });
  const next = cur + gain;
  await actor.update({ "system.corruption.value": next });
  const capNote = gain < rolled ? `, выпало ${rolled}, предел Cor ${cap || 100}` : "";
  await card(actor, title, `+${gain} Порчи${note}${capNote} (${cur} → ${next}).`);
}

/**
 * Применить эффект. psyker — актор карточки; selected — акторы выделенных
 * токенов (для who:"selected" и теста Страха не на себя).
 */
export async function runPhenFx(fx, psyker, selected = []) {
  const targets = (fx.who === "self" || fx.self) ? [psyker] : selected;
  if (!targets.length) return ui.notifications?.warn("Выделите токены тех, на кого действует эффект.");
  switch (fx.kind) {
    case "cor":
      for (const a of targets) await addCorruption(a, fx.formula,
        { cap: Number(fx.cap) || 0, eligibleMax: Number(fx.eligibleMax) || 0, warprod: !!fx.warprod, source: fx.source || "", satSource: fx.satSource || "" });
      break;
    case "cond": for (const a of targets) await applyCritEffectPill(a, { key: fx.key, formula: fx.formula }); break;
    case "fear": {
      const { rollAbominableFear } = await import("./plague-marine.mjs");
      for (const a of targets) await rollAbominableFear(a, fx.rating, a.uuid === psyker.uuid ? psiAmplifier(psyker).filter : 0);
      break;
    }
    case "rage":
      for (const a of targets) {
        await a.update({ "system.inRage": true });
        await card(a, "Варп-Безумие", "Ярость на один Раунд — снимите в конце Раунда.");
      }
      break;
    case "noManifest": {
      const until = (Number(game.time?.worldTime) || 0) + (Number(fx.seconds) || 3600);
      await psyker.setFlag(NS, NO_MANIFEST_FLAG, until);
      await card(psyker, "Духовное Иссушение", "Не может манифестировать психосилы в течение часа (по Летоисчислению).");
      break;
    }
    case "damage": {
      const r = await new Roll(String(fx.formula)).evaluate();
      const { applyDamageToActor } = await import("./damage.mjs");
      let hitLocation = "Торс";
      if (fx.rollLocation) {
        const { hitLocation: locate } = await import("./attack-outcome.mjs");
        const loc = await new Roll("1d100").evaluate();
        hitLocation = locate({ rv: loc.total, hit: true }).label;
      }
      await applyDamageToActor(psyker, { rawDamage: r.total, penetration: Number(fx.pen) || 0,
        damageType: fx.damageType || "impact", damageSubtype: "",
        hitLocation, weaponName: fx.name || "Фурии", warpSoak: fx.warp ?? true,
        ignoreShield: !!fx.ignoreShield, melee: false });
      break;
    }
    case "test": {
      const wTotal = Number(psyker.system?.characteristics?.[fx.char]?.total) || 0;
      const bpr = Number(psyker.system?.psyker?.rating) || 0;
      const { filter } = psiAmplifier(psyker);
      const threshold = wTotal + (Number(fx.mod) || 0) + (Number(fx.perBpr) || 0) * bpr + filter;
      const r = await new Roll("1d100").evaluate();
      const ok = testOutcome(r.total, threshold).success;
      await card(psyker, fx.label, `W${fx.mod}+${fx.perBpr}×бPR${filter ? `+${filter} (Пси-фильтр)` : ""}: порог <b>${threshold}</b>, бросок <b>${r.total}</b> — ${ok
        ? `<span class="roll-success">Успех</span>: агония разрывает Вуаль — Прорыв «Великое Пришествие».`
        : `<span class="roll-failure">Провал</span>: псайкер обращается в прах.`}`);
      break;
    }
  }
}
