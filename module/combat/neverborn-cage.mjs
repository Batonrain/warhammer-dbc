// module/combat/neverborn-cage.mjs
// Клеть Нерождённых (core стр. 251) — кнопки предмета: сорвать и метнуть плод
// (демон встаёт на сцену враждебным, срок 1d5+3 Ходов — дестабилизация
// apps/demon-summon.mjs, форма "cage"), ритуал отращивания плода (урон в W).
// Числа и состояние — rules/neverborn-cage.mjs.
// shortcut: демон встаёт рядом с бросившим, а не в точке падения плода — ГМ двигает токен;
// сам бросок (BS, отклонение) — как у гранаты за столом. Делать точку, если игроки попросят.

import { esc } from "../helpers/utils.mjs";
import { CANCEL, payActions, askChoice, cultCard } from "./cult-common.mjs";
import { NS, CAGE_FLAG, CAGE_POSSESSION_AT, cageState, cageFruits, cageRitualDamage } from "../rules/neverborn-cage.mjs";

const fruitLabel = (st, i) => `Плод ${i + 1}${st.demons[i] ? ` — ${st.demons[i]}` : " — демон не вписан"}`;

async function saveCage(item, st) {
  await item.setFlag(NS, CAGE_FLAG, { demons: st.demons, ripe: st.ripe });
}

async function askDemonName() {
  const name = await foundry.applications.api.DialogV2.prompt({
    window: { title: "Клеть Нерождённых" },
    content: `<p style="margin:4px 6px;">Кто заключён в этом плоде? Имя Низшего Демона или Малого Демонического Зверя из Бестиария — запомнится за плодом.</p>
      <div class="atk-dlg-row"><input type="text" name="n" class="pm-input"/></div>`,
    ok: { label: "Вписать", callback: (_e, b) => String(b.form.elements.n.value ?? "").trim() },
    rejectClose: false
  }).catch(() => null);
  return name || null;
}

/** Сорвать плод и метнуть: демон плода — на сцену, враждебен всему живому, 1d5+3 Ходов. */
export async function throwCageFruit(item) {
  const actor = item?.actor;
  if (!actor) return CANCEL;
  if (!item.system?.equipped) return ui.notifications.warn("⚠️ Клеть растит плоды, только когда надета на грудь или пояс.") && CANCEL;
  const st = cageState(item);
  const ripe = cageFruits(st);
  if (!ripe.length) return ui.notifications.warn("⚠️ Все плоды сорваны — отрастите ритуалом.") && CANCEL;
  const pick = ripe.length === 1 ? String(ripe[0])
    : await askChoice("Клеть Нерождённых", "Плод:", ripe.map(i => ({ value: String(i), label: fruitLabel(st, i) })));
  const idx = Number(pick);
  if (pick == null || !ripe.includes(idx)) return CANCEL;
  const name = st.demons[idx] || await askDemonName();
  if (!name) return CANCEL;
  if (!await payActions(actor, 1, { physical: true, what: "бросок плода" })) return CANCEL;
  st.demons[idx] = name;
  st.ripe[idx] = false;
  await saveCage(item, st);
  await cultCard(actor, "Клеть Нерождённых", [
    `Сорван и брошен плод: <b>${esc(name)}</b> в Истинной Форме на 1d5+3 Ходов. Бросок — как граната; демон встаёт у бросившего — ГМ ставит токен в точку падения.`,
    "Демон враждебен всему живому, связывается Владычеством. Изгнанный — возвращается в клеть; плод отращивается ритуалом."
  ], { icon: "🫀" });
  const { defaultSpawnDemonFn } = await import("../apps/demon-summon.mjs");
  await defaultSpawnDemonFn(name, actor.uuid, { hostile: true, startDestabilize: "cage" });
  return true;
}

/** Ритуал 5 минут: плод отрастает, носитель получает урон в W по Качеству Клети. */
export async function regrowCageFruit(item) {
  const actor = item?.actor;
  if (!actor) return CANCEL;
  const st = cageState(item);
  const picked = cageFruits(st, false);
  if (!picked.length) return ui.notifications.warn("⚠️ Все три плода висят — отращивать нечего.") && CANCEL;
  const pick = picked.length === 1 ? String(picked[0])
    : await askChoice("Клеть Нерождённых", "Отрастить:", picked.map(i => ({ value: String(i), label: fruitLabel(st, i) })));
  const idx = Number(pick);
  if (pick == null || !picked.includes(idx)) return CANCEL;
  const formula = cageRitualDamage(item.system?.quality);
  const roll = await new Roll(formula).evaluate();
  const { applyCharDamage } = await import("./char-damage.mjs");
  const res = await applyCharDamage(actor, "wp", roll.total);
  st.ripe[idx] = true;
  await saveCage(item, st);
  const demon = st.demons[idx] ? `«${esc(st.demons[idx])}»` : "этого плода";
  await cultCard(actor, "Клеть Нерождённых: ритуал", [
    `5 минут ритуала — плод ${idx + 1} отрос. Урон в W: ${esc(formula)} = <b>${res.applied}</b> (W ${res.before} → ${res.after}).`,
    res.applied >= CAGE_POSSESSION_AT ? `⚠️ W упала на ${CAGE_POSSESSION_AT}+ — демон ${demon} может немедленно провести против персонажа Атаку Одержимостью.` : ""
  ], { icon: "🫀" });
  return true;
}
