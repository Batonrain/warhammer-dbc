// module/combat/rubric-reroll.mjs
// Рубрика Аримана (стр. Колдуна Рубрики): «При взятии этого Архетипа может
// перебросить любые из старых мутаций» — разовое действие. Кнопка Черты:
// выбрать старые собственные мутации (не Дары Богов и не выданные предметами —
// rules/corruption-thresholds.mjs::ownCommonMutations); на каждую открывается обычное
// окно мутаций (там же второй кубик Рубрики), и старая убирается только по «Получить»
// новой — «Отмена» её не теряет. Метка «переброс сделан» ставится на первой выдаче;
// повтор — только ГМ.

import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { ownCommonMutations } from "../rules/corruption-thresholds.mjs";
import { hasRubricOfAhriman } from "../rules/rubric-sorcerer.mjs";

const NS = "warhammer-dbc";
export const RUBRIC_REROLL_FLAG = "rubricMutationsRerolled";

/** Можно ли ещё перебросить: Черта есть и переброс не сделан (ГМу — всегда). */
export function rubricRerollAllowed(actor, isGM = false) {
  if (!hasRubricOfAhriman(actor)) return { ok: false, why: "Нет Черты Рубрика Аримана." };
  if (!isGM && actor?.flags?.[NS]?.[RUBRIC_REROLL_FLAG]) return { ok: false, why: "Старые мутации уже перебрасывались при взятии Архетипа." };
  return { ok: true, why: "" };
}

export async function rerollOldMutations(actor) {
  const gate = rubricRerollAllowed(actor, !!game.user?.isGM);
  if (!gate.ok) return ui.notifications.warn(`⚠️ ${gate.why}`);
  const old = ownCommonMutations(actor.items);
  if (!old.length) return ui.notifications.info("Старых мутаций нет — перебрасывать нечего.");
  const picked = await foundry.applications.api.DialogV2.wait({
    window: { title: `Рубрика Аримана — ${actor.name}` }, classes: ["warhammer-dbc", "wh-holo"],
    content: `<p>Какие мутации перебросить? Каждая уберётся и бросится заново.</p>${old.map(m =>
      `<label style="display:block;"><input type="checkbox" name="pick" value="${esc(m.id)}"/> ${esc(m.name)}</label>`).join("")}`,
    buttons: [{ action: "ok", label: "Перебросить", default: true,
      callback: (_e, button) => [...button.form.querySelectorAll("input[name=pick]:checked")].map(i => i.value) },
    { action: "cancel", label: "Отмена" }],
    rejectClose: false
  }).catch(() => null);
  if (!Array.isArray(picked) || !picked.length) return "cancel";
  const names = picked.map(id => actor.items.get(id)?.name).filter(Boolean);
  await postTestCard(actor, { title: `Рубрика Аримана — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">Переброс старых мутаций: ${names.map(n => `«${esc(n)}»`).join(", ")} — каждая заменяется по «Получить» в окне мутаций.</div>`] }, { sound: false });
  // Право на переброс тратится выбором: иначе «Отмена» и новый заход бросали бы d100 до нужной мутации.
  await actor.setFlag(NS, RUBRIC_REROLL_FLAG, true);
  const { rollMutationOrGift } = await import("../sheets/tabs/mutations.mjs");
  for (const replaceId of picked) await rollMutationOrGift(actor, { replaceId });
  return undefined;
}

export const RUBRIC_REROLL_API = { rerollOldMutations };
