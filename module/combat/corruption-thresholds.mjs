// module/combat/corruption-thresholds.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ПОРОГИ ПОРЧИ — Foundry-сторона rules/corruption-thresholds.mjs (core-10 п.5–7).
//
//  onCorruptionUpdate(actor, before, options) — после правки актора (hooks.mjs,
//  updateActor у клиента, внёсшего правку): Порча выросла через непройденный
//  порог → карточка с кнопкой «Бросить мутацию» (лоялисту — «Чистые: тесты
//  двух Характеристик»); Порча дошла до 100 → карточка Cor 100; «на грани» —
//  пересверка при каждой правке Порчи или Бесчестия.
//  Порча «от Провала» (Чудесное Спасение, гнев Богов) — update-опция
//  CORRUPTION_FROM_FAILURE_OPTION: окно мутации откроется с этой галочкой.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { mutationThresholdTable } from "../rules/character.mjs";
import { MUTATIONS_AS_ASTARTES } from "../rules/squat-traits.mjs";
import { hasMechanicusImplants } from "../rules/archmagos-talents.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import {
  newlyCrossed, passedAfter, cor100Outcome, brinkUpdate, pureAvailableChars, pureResisted,
  PASSED_FLAG, PURE_CHARS_FLAG, ASCENSION_PENDING_FLAG, COR_MAX,
  FAITH_MIRACLES_CAPABILITY, ownCommonMutations
} from "../rules/corruption-thresholds.mjs";
import { wulfenThresholdBestial, wulfenInsteadOfMutation, hasWulfenCurse } from "../rules/wulfen.mjs";
import { earthCurseSuppressed } from "../rules/earth-curse.mjs";

const NS = "warhammer-dbc";
export const CORRUPTION_FROM_FAILURE_OPTION = "whCorruptionFromFailure";
const PURE_CHAR_KEYS = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"];

/** Таблица порогов этого актора (лоялист-Десантник — с Cor 60). */
export function actorThresholdTable(actor) {
  return mutationThresholdTable(actor?.system ?? {}, { asAstartes: hasRuleFlag(actor, MUTATIONS_AS_ASTARTES),
    mechanicus: hasMechanicusImplants(actor) });
}

const btn = (cls, actor, label, extra = "") =>
  `<button type="button" class="${cls}" data-actor-uuid="${esc(actor.uuid)}" ${extra}>${label}</button>`;

/**
 * Правка актора закончена. before = { cor, inf } до правки.
 * @param {Actor} actor
 * @param {{cor:number, inf:number}} before
 * @param {{fromFailure?:boolean}} [opts]
 */
export async function onCorruptionUpdate(actor, before, { fromFailure = false } = {}) {
  const cor = Number(actor?.system?.corruption?.value) || 0;
  const inf = Number(actor?.system?.characteristics?.inf?.total) || 0;
  const oldCor = Number(before?.cor) || 0;
  const loyalist = actor.system?.alignment === "loyalist";
  // «Император Хранит» (стр. 439): способные манифестировать Чудеса Веры иммунны к мутациям.
  const faith = hasRuleFlag(actor, FAITH_MIRACLES_CAPABILITY);

  // «На грани» (стр. 440): пересверка при каждой правке Порчи или Бесчестия.
  if (actor.getFlag?.(NS, ASCENSION_PENDING_FLAG)) {
    const r = brinkUpdate({ cor, inf });
    if (r) {
      await actor.unsetFlag(NS, ASCENSION_PENDING_FLAG);
      await postTestCard(actor, { icon: `${rollIcon("skull", "#c070ff")} `, title: `Порча 100 — ${esc(actor.name)}`,
        lines: [r === "saved"
          ? `<div class="roll-threshold"><span class="roll-success">Порча отступила раньше Бесчестия — ${esc(actor.name)} спасён и остаётся собой.</span></div>`
          : `<div class="roll-threshold"><span class="roll-failure">Бесчестие упало ниже 100 прежде Порчи — ${esc(actor.name)} мутирует в безумное Отродье Варпа.</span></div>`] });
    }
  }

  const table = actorThresholdTable(actor);
  const passed = actor.getFlag?.(NS, PASSED_FLAG);
  if (cor <= oldCor) {
    // Снижение у персонажа без флага (старше этой механики): запомнить пороги по прежней
    // Порче, иначе повторный рост выдал бы мутацию за уже пройденный порог (ревью core-10).
    if (cor < oldCor && !Array.isArray(passed)) await actor.setFlag(NS, PASSED_FLAG, table.filter(t => t <= oldCor));
    return;
  }
  const crossed = newlyCrossed(oldCor, cor, table, Array.isArray(passed) ? passed : null);
  if (crossed.length) {
    await actor.setFlag(NS, PASSED_FLAG, passedAfter(oldCor, table, Array.isArray(passed) ? passed : null, crossed));
    for (const t of crossed) {
      const lines = [`<div class="roll-threshold">Порча <b>${oldCor} → ${cor}</b>: пройден порог мутации <b>${t}</b>.</div>`];
      if (faith) {
        lines.push(`<div class="roll-threshold"><span class="roll-success">Чудеса Веры: иммунен к мутациям — мутации нет.</span></div>`);
      } else if (loyalist && wulfenThresholdBestial(actor)) {
        // Проклятье Вульфена (VI, М3В): порог не даёт мутации — облик звереет.
        lines.push(`<div class="roll-threshold">🐺 Проклятье Вульфена: мутации нет, но облик звереет — клыки длиннее, шерсть гуще.</div>`);
      } else if (loyalist) {
        lines.push(`<div class="roll-threshold">Чистый: тесты двух Характеристик +0 по выбору (не тех, что на прошлых порогах); хотя бы один Успех — мутации нет.</div>`,
          btn("wh-pure-test-btn", actor, "Чистые: тесты двух Характеристик"));
      } else {
        lines.push(fromFailure ? `<div class="roll-threshold">Порча «от Провала» — без сдвига ±Inf.b и второго броска Неделимого.</div>` : "",
          btn("wh-cor-mutation-btn", actor, "Бросить мутацию", `data-failed="${fromFailure ? 1 : 0}"`));
      }
      await postTestCard(actor, { icon: `${rollIcon("skull", "#c070ff")} `, title: `Порог мутации — ${esc(actor.name)}`, lines });
    }
  }
  // Предел Порчи — system.corruption.limit (Путь Проклятия Аэльдари: 100+25), иначе 100.
  const limit = Number(actor.system?.corruption?.limit) || COR_MAX;
  if (cor >= limit && oldCor < limit) await postCor100Card(actor, inf);
}

/** Карточка Cor 100 (стр. 440). */
async function postCor100Card(actor, inf) {
  const out = cor100Outcome({ alignment: actor.system?.alignment, inf });
  const lines = [];
  if (out === "loyalist" && hasRuleFlag(actor, FAITH_MIRACLES_CAPABILITY)) {
    lines.push(`<div class="roll-threshold">Чистый с Чудесами Веры достиг Порчи 100: тест W+0 — при Успехе он может попытаться убить себя, прежде чем Порча поглотит его.</div>`,
      btn("wh-cor-faith-btn", actor, "Тест W+0 (Император Хранит)"));
  } else if (out === "loyalist" && hasWulfenCurse(actor)) {
    // Проклятье Вульфена (VI, М3В): на 100 Порчи — не Хаосит, а Вульфен (решает МИ).
    const sup = earthCurseSuppressed(actor);
    lines.push(`<div class="roll-threshold">🐺 Проклятье Вульфена: Digitigrade (2), Unnatural S, T и A (+2), когти и укус, −20 на речь.</div>`,
      sup ? `<button type="button" disabled>Подавлено: ${esc(sup)}</button>` : btn("wh-cor-wulfen-btn", actor, "🐺 Стать Вульфеном"),
      ...(sup ? [btn("wh-cor-turn-btn", actor, "Стать Хаоситом (Cor 10)")] : []));
  } else if (out === "loyalist") {
    lines.push(`<div class="roll-threshold">Чистый достиг Порчи 100: он становится Хаоситом с Cor 10.</div>`,
      btn("wh-cor-turn-btn", actor, "Стать Хаоситом (Cor 10)"));
  } else if (out === "spawn") {
    lines.push(`<div class="roll-threshold"><span class="roll-failure">Бесчестие ниже 100 — ${esc(actor.name)} стремительно мутирует в безумное Отродье Варпа.</span></div>`);
  } else {
    lines.push(`<div class="roll-threshold">Бесчестие ${inf} — ${esc(actor.name)} Возвышается, если выполнено условие какого-либо Возвышения. Иначе он остаётся «на грани» в своей форме, пока Порча не опустится ниже 100 (спасён) или Бесчестие не упадёт ниже 100 (Отродье).</div>`,
      btn("wh-cor-ascend-btn", actor, "Возвысить"), btn("wh-cor-brink-btn", actor, "Условия нет — на грани"));
  }
  await postTestCard(actor, { icon: `${rollIcon("skull", "#c070ff")} `, title: `Порча 100 — ${esc(actor.name)}`, lines });
}

/** Кнопки карточек порогов (hooks.mjs). */
export async function handleCorruptionButton(kind, actor, ds = {}) {
  if (!actor?.isOwner) { ui.notifications?.warn("Это решает владелец персонажа или МИ."); return false; }
  // Судьбу на Cor 100 решает Мастер: Возвышение, «на грани», обращение Чистого.
  if (["brink", "ascend", "turn", "wulfen", "wulfenUndo"].includes(kind) && !game.user?.isGM) {
    ui.notifications?.warn("Исход Порчи 100 решает МИ."); return false;
  }
  switch (kind) {
    case "mutation": {
      // Хаосит-Волк: первая мутация превращает в Вульфена (М3В).
      if (wulfenInsteadOfMutation(actor, ownCommonMutations(actor.items).length))
        return (await import("./wulfen.mjs")).becomeWulfen(actor);
      const { rollMutationFromCard } = await import("../sheets/tabs/mutations.mjs");
      return rollMutationFromCard(actor, ds.messageId, { failed: ds.failed === "1", replaceOld: ds.replace === "1" });
    }
    case "faith": return faithCor100Test(actor);
    case "wulfen": return (await import("./wulfen.mjs")).becomeWulfen(actor);
    case "wulfenUndo": return (await import("./wulfen.mjs")).undoWulfen(actor);
    case "pure": return pureThresholdTests(actor);
    case "brink":
      await actor.setFlag(NS, ASCENSION_PENDING_FLAG, true);
      ui.notifications?.info(`${actor.name}: на грани — система сама отследит, что упадёт раньше, Порча или Бесчестие.`);
      return true;
    case "ascend":
      if (typeof actor.sheet?._performAscension === "function") { await actor.sheet._performAscension(); return true; }
      ui.notifications?.info("Возвышение в Демон-Принца проводится на листе Демон-Принца (кнопка «Возвышение»); иные Возвышения — по решению МИ.");
      return false;
    case "turn": {
      await actor.update({ "system.alignment": "heretic", "system.corruption.value": 10 });
      // «Может перебросить свою мутацию уже без провала, или получить её, если до сих
      // пор не было мутаций» (стр. 439) — выбор игрока: кнопка, бросок обычный (±Inf.b).
      const had = ownCommonMutations(actor.items).length > 0;
      await postTestCard(actor, { icon: `${rollIcon("skull", "#c070ff")} `, title: `Обращение — ${esc(actor.name)}`,
        lines: [`<div class="roll-threshold">${esc(actor.name)} становится Хаоситом с Cor 10. Он может ${had ? "перебросить свою мутацию (новая заменяет прежнюю)" : "получить мутацию"} — уже не от Провала.</div>`,
          btn("wh-cor-mutation-btn", actor, had ? "Перебросить мутацию" : "Получить мутацию", `data-failed="0" data-replace="${had ? 1 : 0}"`)] });
      return true;
    }
  }
  return false;
}

/** «Император Хранит» (стр. 439): Cor 100 у Чистого с Чудесами Веры — тест W+0. */
export async function faithCor100Test(actor) {
  const { rollConditionCharTest } = await import("./condition-ticks.mjs");
  const r = await rollConditionCharTest(actor, "wp", 0);
  await postTestCard(actor, { icon: `${rollIcon("shield", "#ffd27a")} `, title: `Император Хранит — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">Сила Воли (<b>${r.eff}</b>): <b>${r.rv}</b> — ${r.success ? "Успех" : "Провал"}</div>`,
      r.success
        ? `<div class="roll-threshold"><span class="roll-success">${esc(actor.name)} может попытаться убить себя, прежде чем Порча поглотит его (решают игрок и МИ). Иначе — обращение.</span></div>`
        : `<div class="roll-threshold"><span class="roll-failure">Порча берёт своё: обычный исход Чистого.</span></div>`,
      btn("wh-cor-turn-btn", actor, "Стать Хаоситом (Cor 10)")] },
    { rolls: r.roll ? [r.roll] : [] });
  return true;
}

/** Чистые: две Характеристики по выбору, тест +0; Успех хотя бы в одном — мутации нет. */
export async function pureThresholdTests(actor) {
  const used = actor.getFlag?.(NS, PURE_CHARS_FLAG) ?? [];
  let avail = pureAvailableChars(PURE_CHAR_KEYS, used);
  if (avail.length < 2) avail = PURE_CHAR_KEYS;   // все использованы — круг начинается заново
  const opts = avail.map(k => `<option value="${k}">${esc(CHARACTERISTICS[k]?.label ?? k)}</option>`).join("");
  const pick = await foundry.applications.api.DialogV2.prompt({
    window: { title: `Чистые: тесты на пороге — ${actor.name}` },
    content: `<p>Две разные Характеристики, тест +0 каждой. Хотя бы один Успех — мутации нет.</p>
      <div class="form-group"><label>Первая</label><select name="a">${opts}</select></div>
      <div class="form-group"><label>Вторая</label><select name="b">${opts}</select></div>`,
    ok: { label: "Бросить", callback: (_e, b) => [b.form.elements.a.value, b.form.elements.b.value] },
    rejectClose: false
  });
  if (!pick) return false;
  if (pick[0] === pick[1]) { ui.notifications?.warn("Нужны две разные Характеристики."); return false; }
  const { rollConditionCharTest } = await import("./condition-ticks.mjs");
  const results = [];
  for (const k of pick) results.push({ k, ...(await rollConditionCharTest(actor, k, 0)) });
  await actor.setFlag(NS, PURE_CHARS_FLAG, [...new Set([...used, ...pick])]);
  const resisted = pureResisted(results);
  await postTestCard(actor, { icon: `${rollIcon("shield", "#8fd0ff")} `, title: `Чистые: тесты на пороге — ${esc(actor.name)}`,
    lines: [...results.map(r => `<div class="roll-threshold">${esc(CHARACTERISTICS[r.k]?.label ?? r.k)} (<b>${r.eff}</b>): <b>${r.rv}</b> — ${r.success ? "Успех" : "Провал"}</div>`),
      `<div class="roll-threshold">${resisted ? `<span class="roll-success">Мутации нет.</span>` : `<span class="roll-failure">Мутация (от Провала). Мутация у Чистого одна — новая заменяет прежнюю.</span>`}</div>`] },
    { rolls: results.map(r => r.roll) });
  if (!resisted) {
    const { rollMutationOrGift } = await import("../sheets/tabs/mutations.mjs");
    await rollMutationOrGift(actor, { failed: true, replaceOld: true });
  }
  return true;
}
