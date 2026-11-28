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
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { critPillsHtml, applyCritEffectPill } from "./crit-effect-parser.mjs";
import { charDamageButtonHtml } from "./char-damage-button.mjs";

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
  const list = FX[label] ?? [];
  const onSelf = f => f.who === "self" || f.self;
  if (!peril && daemonicNature) return list.filter(f => !onSelf(f)).map(f => ({ ...f }));
  return list.map(f => ({ ...f }));
}

/** Кнопки эффектов для карточки. actorUuid — псайкер. */
export function phenFxHtml(fxList, actorUuid) {
  if (!fxList?.length) return "";
  const parts = [];
  for (const f of fxList) {
    if (f.kind === "cond" && f.who === "self") { parts.push(critPillsHtml([{ key: f.key, formula: f.formula }], actorUuid)); continue; }
    if (f.kind === "charDmg") { parts.push(charDamageButtonHtml({ formula: f.formula, keys: f.keys }, { actorUuid, source: "Варп-Прорыв" })); continue; }
    const label = {
      cor: `☠ +${f.formula} Порчи ${f.who === "selected" ? "выделенным" : "псайкеру"}`,
      fear: `😱 Тест Страха (${f.rating}) ${f.self ? "псайкеру" : "выделенным"}`,
      damage: `🩸 ${f.label || f.formula}`,
      rage: "😡 Ярость выделенным (1 Раунд)",
      noManifest: "⛔ Запрет манифестации на 1 час",
      test: `🎲 Тест ${f.label}: W${f.mod}+${f.perBpr}×бPR`,
      cond: `Оглушение выделенным ${f.formula ?? ""} Р.`
    }[f.kind] ?? f.kind;
    const note = f.note ? ` <i>(${esc(f.note)})</i>` : "";
    parts.push(`<button type="button" class="wh-psyfx-btn" data-actor-uuid="${esc(actorUuid)}" data-fx="${esc(JSON.stringify(f))}">${esc(label)}${note}</button>`);
  }
  const html = parts.filter(Boolean).join("");
  return html ? `<div class="wh-crit-pills wh-psyfx">${html}</div>` : "";
}

/** Запрет манифестации (Духовное Иссушение) ещё действует. */
export function noManifestBlocks(actor, worldTime = globalThis.game?.time?.worldTime ?? 0) {
  const until = Number(actor?.getFlag?.(NS, NO_MANIFEST_FLAG)) || 0;
  return until > Number(worldTime);
}

async function card(actor, title, line) {
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">${esc(title)} — ${esc(actor.name)}</div><div class="roll-threshold">${line}</div></div>` });
}

async function addCorruption(actor, formula) {
  const r = await new Roll(String(formula)).evaluate();
  const cur = Number(actor.system?.corruption?.value) || 0;
  const next = Math.min(100, cur + r.total);
  await actor.update({ "system.corruption.value": next });
  await card(actor, "Порча Варпа", `+${r.total} Порчи (${cur} → ${next}).`);
}

/**
 * Применить эффект. psyker — актор карточки; selected — акторы выделенных
 * токенов (для who:"selected" и теста Страха не на себя).
 */
export async function runPhenFx(fx, psyker, selected = []) {
  const targets = (fx.who === "self" || fx.self) ? [psyker] : selected;
  if (!targets.length) return ui.notifications?.warn("Выделите токены тех, на кого действует эффект.");
  switch (fx.kind) {
    case "cor": for (const a of targets) await addCorruption(a, fx.formula); break;
    case "cond": for (const a of targets) await applyCritEffectPill(a, { key: fx.key, formula: fx.formula }); break;
    case "fear": {
      const { rollAbominableFear } = await import("./plague-marine.mjs");
      for (const a of targets) await rollAbominableFear(a, fx.rating);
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
      await applyDamageToActor(psyker, { rawDamage: r.total, penetration: 0, damageType: "impact", damageSubtype: "",
        hitLocation: "Торс", weaponName: "Фурии", warpSoak: true, melee: false });
      break;
    }
    case "test": {
      const wTotal = Number(psyker.system?.characteristics?.[fx.char]?.total) || 0;
      const bpr = Number(psyker.system?.psyker?.rating) || 0;
      const threshold = wTotal + (Number(fx.mod) || 0) + (Number(fx.perBpr) || 0) * bpr;
      const r = await new Roll("1d100").evaluate();
      const ok = r.total <= threshold;
      await card(psyker, fx.label, `W${fx.mod}+${fx.perBpr}×бPR: порог <b>${threshold}</b>, бросок <b>${r.total}</b> — ${ok
        ? `<span class="roll-success">Успех</span>: агония разрывает Вуаль — Прорыв «Великое Пришествие».`
        : `<span class="roll-failure">Провал</span>: псайкер обращается в прах.`}`);
      break;
    }
  }
}
