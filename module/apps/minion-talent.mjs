// module/apps/minion-talent.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Покупка Таланта «Миньон Хаоса» (корбук стр. 111).
//
//  Талант один, а Миньонов, которых он даёт, — двадцать разных: четыре группы
//  на пять уровней силы. Уровень Таланта, требования к Хозяину и, значит,
//  цена зависят от выбранной пары, поэтому пара спрашивается ПРИ ПОКУПКЕ, а не
//  вписывается потом руками: купленный «просто Миньон» не сказал бы ни во
//  сколько он обошёлся, ни кого по нему создавать.
//
//  Выбор ложится в три места. В system.specialization — для глаз: там он виден
//  в списке Талантов на листе. В флаг warhammer-dbc.minionSlot — для машины: по
//  нему считаются слоты в блоке СОЦИУМа и предлагается генератор. В
//  system.aptSource — для цены: вторая склонность берётся у Характеристики
//  выбранной группы (masterChar), а не из статичной записи пака (там лежит
//  только "social" — верно для группы «Человек», для остальных нет), см.
//  DYNAMIC_APT_TALENTS в constants/advancement.mjs (wdbc-ije).
//
//  Тот же приём, что у Mastery и Beyond Human (promptDynamicAptTalent рядом):
//  Талант, у которого цена зависит от выбора, спрашивает выбор до оплаты.
// ════════════════════════════════════════════════════════════════════════════

import { MINION_GROUPS, MINION_TIERS, MINION_TIER_ORDER,
         MINION_TALENT_FLAG } from "../constants/minions.mjs";
import { talentRequirements, isMinionTalent, minionSlotOf, waivesMinionInfamy, uniqueTierTaken } from "../rules/minion-build.mjs";
import { esc } from "../helpers/utils.mjs";

/** Подпись пары для списка Талантов: «Демон, Высший». */
export function minionSlotLabel(group, tier) {
  const g = MINION_GROUPS[group]?.label || "?";
  const t = MINION_TIERS[tier]?.label   || "?";
  return `${g}, ${t}`;
}

/**
 * Диалог выбора группы и силы. Возвращает { group, tier, talentTier, label } или
 * null, если покупку отменили.
 *
 * Требования показываются рядом с выбором и не запирают кнопку: книга даёт ГМу
 * право разрешить исключение, а система в таких местах предупреждает, но не
 * запрещает.
 */
export function promptMinionSlot(actor, doc) {
  const groupRows = Object.entries(MINION_GROUPS)
    .map(([key, def]) => `<option value="${key}">${esc(def.label)}</option>`).join("");
  const tierRows = MINION_TIER_ORDER
    .map(key => `<option value="${key}">${esc(MINION_TIERS[key].label)}</option>`).join("");

  return new Promise(resolve => {
    new Dialog({
      title: `${doc?.name || "Миньон Хаоса"}: какой Миньон`,
      content: `
        <form class="wh-minion-slot">
          <p class="dyn-hint">Талант берётся отдельно на каждого слугу (стр. 111). Группа задаёт
             Характеристику Хозяина, от которой идут Лояльность и максимум Миньонов, а сила —
             уровень Таланта, бюджеты создания и Редкость снаряжения.</p>
          <div class="atk-dlg-row">
            <label>Группа:</label>
            <select id="minion-group" class="pm-input pm-wide">${groupRows}</select>
          </div>
          <div class="atk-dlg-row">
            <label>Сила:</label>
            <select id="minion-tier" class="pm-input pm-wide">${tierRows}</select>
          </div>
          <div class="minion-slot-preview" id="minion-slot-preview"></div>
        </form>`,
      buttons: {
        ok: {
          label: "Купить",
          callback: html => {
            const group = String(html.find("#minion-group").val() || "");
            const tier  = String(html.find("#minion-tier").val()  || "");
            if (!MINION_GROUPS[group] || !MINION_TIERS[tier]) return resolve(null);
            // Превосходящий Миньон — только один (core-12-m п.7).
            if (uniqueTierTaken(actor, tier)) {
              ui.notifications?.warn(`${MINION_TIERS[tier].label}: у Хозяина такой уже есть — может быть только один.`);
              return resolve(null);
            }
            resolve({
              group, tier,
              talentTier: MINION_TIERS[tier].talentTier,
              label: minionSlotLabel(group, tier)
            });
          }
        },
        cancel: { label: "Отмена", callback: () => resolve(null) }
      },
      default: "ok",
      close: () => resolve(null),
      render: html => {
        const upd = () => {
          const group = String(html.find("#minion-group").val() || "");
          const tier  = String(html.find("#minion-tier").val()  || "");
          const def   = MINION_TIERS[tier];
          const ignoreInfamy = waivesMinionInfamy(actor, group);
          const req   = talentRequirements(actor, group, tier, { ignoreInfamy });
          if (uniqueTierTaken(actor, tier)) req.missing = [...(req.missing ?? []), "Превосходящий Миньон уже есть — может быть только один"];
          const miss  = req.missing?.length
            ? `<div class="minion-slot-miss">Не хватает: ${esc(req.missing.join("; "))}</div>`
            : `<div class="minion-slot-ok">Требования выполнены</div>`;
          html.find("#minion-slot-preview").html(`
            <div class="minion-slot-line">Уровень Таланта: <b>${def?.talentTier ?? "?"}</b>
              · Требование: <b>${esc(req.skillNote || "")}</b></div>
            <div class="minion-slot-line">${esc(MINION_GROUPS[group]?.hint || "")}</div>
            ${ignoreInfamy ? `<div class="minion-slot-line">Требование по Бесчестию снято Чертой Архетипа.</div>` : ""}
            ${miss}`);
        };
        html.find("#minion-group, #minion-tier").on("change", upd);
        upd();
      }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-minion-slot-dialog"], width: 480 }).render(true);
  });
}

/**
 * Записать выбор в копию предмета перед созданием на листе. Уровень Таланта
 * подменяется выбранным: цена считается по нему, а не по единице из пака.
 */
export function applyMinionSlot(obj, pick) {
  obj.system = obj.system || {};
  obj.system.specialization = pick.label;
  obj.system.tier = pick.talentTier;
  // Вторая склонность цены (стр. 23, 111) — от Характеристики выбранной
  // группы (masterChar: Fel у Человека и т.д.), не статичная запись пака —
  // тот же механизм "aptSource", что у Mastery/Beyond Human (advance.mjs,
  // DYNAMIC_APT_TALENTS в constants/advancement.mjs), иначе цена никогда не
  // доходит до Дружественной категории даже при обеих нужных склонностях
  // (wdbc-ije).
  obj.system.aptSource = MINION_GROUPS[pick.group]?.masterChar || "";
  obj.flags = obj.flags || {};
  obj.flags["warhammer-dbc"] = {
    ...(obj.flags["warhammer-dbc"] || {}),
    [MINION_TALENT_FLAG]: { group: pick.group, tier: pick.tier }
  };
  return obj;
}

/**
 * Разовая миграция: «Миньон Хаоса», купленный ДО того, как цена стала
 * зависеть от Характеристики группы (wdbc-ije), несёт пару группа+сила во
 * флаге, но не несёт aptSource — их обычный пересчёт цены (setAptitudes,
 * sheets/tabs/advance.mjs) молча продолжал бы использовать старую статичную
 * запись пака (только "social"), даже если игрок довписывал вторую нужную
 * склонность вручную. Здесь только простановка aptSource; сама цена
 * пересчитывается штатным setAptitudes актора — не дублируем формулу.
 */
export async function backfillMinionAptSource() {
  let fixed = 0;
  for (const actor of game.actors ?? []) {
    const items = actor.items.filter(it => isMinionTalent(it) && !it.system?.aptSource);
    if (!items.length) continue;
    const updates = items
      .map(it => ({ it, group: minionSlotOf(it).group }))
      .filter(({ group }) => MINION_GROUPS[group])
      .map(({ it, group }) => ({ _id: it.id, "system.aptSource": MINION_GROUPS[group].masterChar }));
    if (!updates.length) continue;
    try {
      await actor.updateEmbeddedDocuments("Item", updates);
      const { setAptitudes } = await import("../sheets/tabs/advance.mjs");
      await setAptitudes(actor, actor.system.aptitudes || []);
      fixed += updates.length;
    } catch (e) { console.warn(`Warhammer DBC | Довыдача aptSource Миньонам ${actor.name}:`, e); }
  }
  if (fixed) console.log(`Warhammer DBC | Миньон Хаоса: проставлен aptSource и пересчитана цена у ${fixed} Талантов.`);
  return fixed;
}
