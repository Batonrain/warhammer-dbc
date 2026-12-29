// module/combat/curse-test.mjs
// Тест проклятья перед броском на расстройство (М3В, Сергей 26.12): строка с кнопкой
// в карточке расстройства и сам тест. Условия — rules/curse-test.mjs; макет — maket-m.png.

import { esc } from "../helpers/utils.mjs";
import { postTestCard, rollStatLine, outcomeHtml } from "../helpers/test-card.mjs";
import { curseTestOf, fleshChangeOutcome, BATTLE_HAZE_TRAIT_ID } from "../rules/curse-test.mjs";

const sg = n => `${n >= 0 ? "+" : ""}${n}`;

/** Секция карточки расстройства: «Перед броском на расстройство: <проклятье> — тест Воли +N [🎲 Бросить]». "" — проклятья нет. */
export function curseTestSection(actor) {
  const t = curseTestOf(actor);
  if (!t) return "";
  if (t.suppressed) return `<div class="roll-threshold">Перед броском на расстройство: <b>${esc(t.name)}</b> — подавлено (${esc(t.suppressed)}).</div>`;
  return `<div class="roll-threshold">Перед броском на расстройство: <b>${esc(t.name)}</b> — тест Воли ${sg(t.mod)}
    <button type="button" class="wh-curse-test-btn" data-actor-uuid="${esc(actor.uuid)}">🎲 Бросить</button>
    <div class="dim">МИ может потребовать тест и сам — пункт «Тест проклятья» в меню Безумия на листе.</div></div>`;
}

/** Тест проклятья и его последствия. */
export async function rollCurseTest(actor) {
  const t = curseTestOf(actor);
  if (!actor || !t || t.suppressed) return false;
  const { rollConditionCharTest } = await import("./condition-ticks.mjs");
  const r = await rollConditionCharTest(actor, "wp", t.mod);
  const lines = [];
  if (!r.success && t.fail === "fleshChange") {
    const o = fleshChangeOutcome(actor);
    if (o.kind === "spawn") lines.push(`<div class="roll-threshold"><span class="roll-failure">Лоялист стремительно деградирует в Отродье Хаоса — решает МИ.</span></div>`);
    else lines.push(`<div class="roll-threshold">Случайная мутация по выбору МИ${o.failed ? "" : " — Покровитель позволяет бросать как обычно"}.</div>`,
      `<button type="button" class="wh-cor-mutation-btn" data-actor-uuid="${esc(actor.uuid)}" data-failed="${o.failed ? 1 : 0}">Бросить мутацию</button>`);
  }
  if (!r.success && t.fail === "battleHaze") lines.push(await grantBattleHaze(actor));
  await postTestCard(actor, { icon: "⚠ ", title: `${t.name} — ${esc(actor.name)}`,
    threshold: rollStatLine({ label: `W${sg(t.mod)}`, base: r.base, parts: r.parts, threshold: r.eff, rv: r.rv, rerollNote: r.rerollNote }),
    outcome: outcomeHtml(r.success, r.success ? "Успех — проклятье не проявилось" : "Провал — проклятье проявляется"), lines
  }, { rolls: r.roll ? [r.roll] : [] });
  return true;
}

async function grantBattleHaze(actor) {
  if (actor.items.some(i => i.type === "trait" && /Battle Haze|Боевая Дымка/i.test(i.name))) return `<div class="roll-threshold">Боевая Дымка уже действует.</div>`;
  const doc = await game.packs?.get("warhammer-dbc.traits")?.getDocument(BATTLE_HAZE_TRAIT_ID).catch(() => null);
  if (!doc) return `<div class="roll-threshold">Черты «Боевая Дымка» нет в компендиуме — МИ выдаёт её вручную.</div>`;
  const data = doc.toObject();
  delete data._id;
  await actor.createEmbeddedDocuments("Item", [data]);
  return `<div class="roll-threshold"><span class="roll-failure">Преомнор-токсин: Черта «Боевая Дымка» на листе — Unnatural WS/BS/A (+4), +1 Реакция, −20 против Оглушения и боли. Вручную: получаемая Усталость ×2, F 0, речь не понимает. Навсегда; Панацея «исцеляет» за 60 Успехов (МИ снимает Черту).</span></div>`;
}
