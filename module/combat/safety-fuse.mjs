// module/combat/safety-fuse.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Инжектор Запала Безопасности (мод И-12, core стр. 171): окно настройки
//  мин./макс. дальности подрыва и строка исхода в чат. Расчёт исхода —
//  rules/launcher-mods.mjs::fuseOutcome.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { FUSE_INERT, FUSE_OVERRUN_FORMULA } from "../rules/launcher-mods.mjs";
import { rollModeData } from "../helpers/test-card.mjs";

/**
 * Спросить мин./макс. дальность подрыва (м). Пусто/0 — без ограничения. Отмена — без настройки (null).
 * @returns {Promise<{min:number, max:number}|null>}
 */
export async function askFuseRange(item) {
  const res = await foundry.applications.api.DialogV2.wait({
    window: { title: `Инжектор Запала — ${item?.name ?? ""}` },
    content: `<p>После Прицеливания можно задать дальность подрыва (м). Пусто — без ограничения.</p>
      <div class="form-group"><label>Не взрываться ближе</label><input type="number" name="min" min="0" step="1" value=""></div>
      <div class="form-group"><label>Взорваться не дальше</label><input type="number" name="max" min="0" step="1" value=""></div>`,
    rejectClose: false,
    buttons: [
      { action: "ok", label: "Задать", default: true,
        callback: (_ev, btn) => ({ min: Number(btn.form.elements.min.value) || 0, max: Number(btn.form.elements.max.value) || 0 }) },
      { action: "skip", label: "Без настройки", callback: () => null }
    ]
  });
  return res && (res.min > 0 || res.max > 0) ? res : null;
}

/** Строка в чат: ракета не взорвалась (ближе минимума) или взорвалась за максимумом. */
export async function postFuseOutcome(actor, item, result, { fuse, distance }) {
  if (result === "normal") return;
  const d = Math.round((Number(distance) || 0) * 10) / 10;
  let content;
  if (result === "inert") {
    content = `🧨 «${esc(item.name)}»: цель в ${d} м — ближе минимума подрыва ${fuse.min} м. Ракета не взрывается, а разбивается о цель: ${FUSE_INERT.damage} I(Cr), Primitive, без Взрыва.`;
  } else {
    const r = await new Roll(FUSE_OVERRUN_FORMULA).evaluate();
    content = `🧨 «${esc(item.name)}»: цель в ${d} м — дальше максимума ${fuse.max} м. Ракета детонирует сама в ${fuse.max + r.total} м от стрелка (через ${r.total} м за отметкой), по цели не попадает — шаблон Взрыва ставится в этой точке.`;
    return ChatMessage.create(rollModeData({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [r], content: `<div class="roll-allout-note">${content}</div>` }));
  }
  return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="roll-allout-note">${content}</div>` });
}
