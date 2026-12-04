// module/combat/vampire-thirst.mjs
// Кнопки Вампира (правила — rules/vampire-thirst.mjs, 595-r7):
//  • vampireBite — укус: кости в W, Обескровливание и Жажда по Стадии, по
//    желанию — Реакции на усиление (Стадия 2+, до двух на Стадии 4+);
//  • thirstUnnatural — 1 Жажды: Unnatural S/T/A +1 на срок Стадии.
import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { canSpendReaction, spendReaction } from "./action-economy.mjs";
import { spendResource, gainResource } from "../apps/resource-pools.mjs";
import { chooseOne } from "./astartes-elite-ui.mjs";
import {
  THIRST_UNNATURAL_FLAG, BATTLE_FORM_FLAG, vampireStage, biteProfile, biteTotals, biteSources, biteStupor, thirstUnnaturalSeconds, thirstUnnaturalRaise
} from "../rules/vampire-thirst.mjs";
import { khornePatron } from "../rules/patron-abilities.mjs";
import { firstTarget } from "./cult-common.mjs";
import { writeToTarget } from "./gm-relay.mjs";

const NS = "warhammer-dbc";
const NO_BODY_FLAG = "vampireNoBody";
const INCORPOREAL_ID = "n0X5lMar6PcyWplu";
const POSSESSION_ID = "NJwdh4ecHSYK3wkY";
const SOURCE_LABEL = { bite: "Укус", claws: "Когти боевой формы (без Ступора и Реакций)", blade: "Клинковое оружие (без Ступора и Реакций)" };
const CHAR_LABEL = { s: "S", t: "T", a: "A" };

/**
 * Укус Вампира: испить кровь (жертва — T). Со Стадии 4 — и от когтей боевой
 * формы, со Стадии 5 — от клинка: без Реакций и без Ступора.
 */
export async function vampireBite(actor) {
  if (actor.getFlag?.(NS, NO_BODY_FLAG)) return ui.notifications.warn("⚠️ Без живого тела Жажда не работает.") && "нет тела";
  const stage = vampireStage(actor);
  const prof = biteProfile(stage);
  const victim = firstTarget();
  const target = victim && victim !== actor ? victim : null;
  const src = biteSources(stage);
  let source = "bite";
  if (src.length > 1) {
    const pick = await chooseOne("Испить кровь", src.map(id => ({ id, label: SOURCE_LABEL[id] })));
    if (!pick) return "отмена";
    source = pick.id;
  }
  // Стадия 1: «узнаёт текущие и макс. Раны, степень Обескровливания и W жертвы (до решения пить кровь)».
  const seen = stage >= 1 && target ? `${target.name}: Раны ${target.system?.wounds?.value ?? "?"}/${target.system?.wounds?.max ?? "?"}, Обескровливание ${Number(target.system?.conditions?.haemorrhagingLevel) || 0}, W ${target.system?.characteristics?.wp?.total ?? "?"}. ` : "";
  let reactions = 0;
  const canReact = source === "bite" && prof.maxReactions > 0 && canSpendReaction(actor, { physical: true });
  if (canReact || seen) {
    const opts = [{ id: "0", label: "Пить кровь" }];
    for (let n = 1; canReact && n <= prof.maxReactions; n++) {
      const t = biteTotals(stage, n);
      opts.push({ id: String(n), label: `${n} Реакц. — ${t.dice}d10 в W, ${t.bleed} Обескровливания, +${t.thirst} Жажды` });
    }
    opts.push({ id: "no", label: "Не пить" });
    const pick = await chooseOne("Укус Вампира", opts, { prompt: `${seen}${canReact ? "Потратить Реакции на усиление укуса?" : "Пить кровь?"}` });
    if (!pick || pick.id === "no") return "отмена";
    for (let i = 0; i < Number(pick.id); i++) {
      if (!(await spendReaction(actor, { physical: true }))) break;
      reactions++;
    }
  }
  const t = biteTotals(stage, reactions);
  const roll = await new Roll(`${t.dice}d10`).evaluate();
  const stupor = biteStupor(stage, source);
  await postTestCard(actor, {
    title: `${source === "bite" ? "Укус Вампира" : "Испить кровь"} — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">${target ? esc(target.name) : "Жертва"} получает <b>${roll.total}</b> (${t.dice}d10) урона в W и ${t.bleed} ур. Обескровливания${reactions ? ` (Реакций потрачено: ${reactions})` : ""}${stupor ? ", затем тест W+10 или Ступор до конца следующего Хода Вампира" : ""}. Вампир получает ${t.thirst} Жажды.${target ? "" : " Жертва не выбрана (T) — урон внесите ей на листе."}</div>`]
  }, { rolls: [roll] });
  if (target) await writeToTarget(target, { kind: "vampireBite", amount: roll.total, bleed: t.bleed, stupor }, actor);
  await gainResource(actor, "thirst", t.thirst, { label: "Испить кровь" });
  return undefined;
}

/** Запись укуса в жертву (владелец/ГМ; gm-relay op «vampireBite»). */
export async function performVampireBite(target, op) {
  const { applyCharDamageButton } = await import("./char-damage-button.mjs");
  const before = Number(target.system?.characteristics?.wp?.total) || 0;
  await applyCharDamageButton(target, { keys: ["wp"], amount: op.amount, source: "Укус Вампира" });
  const { conditionAdjustFields } = await import("../sheets/tabs/conditions.mjs");
  const bleed = conditionAdjustFields(target, "haemorrhaging", op.bleed);
  if (Object.keys(bleed).length) await target.update(bleed);
  const left = Number(target.system?.characteristics?.wp?.total) || 0;
  if (before > 0 && left <= 0) {
    await postTestCard(target, { title: `W опущена до 0 — ${esc(target.name)}`,
      lines: [`<div class="roll-threshold">Укус выпил всю Волю: «Испивающий Души» или «Обратить в Раба Крови» — кнопками Вампира.</div>`] }, { sound: false });
    return true;
  }
  // «Жертвы с покровительством Кхорна проходят автоматически».
  if (!op.stupor || khornePatron(target)) return true;
  const { rollResilienceTest } = await import("./resilience-test.mjs");
  const test = await rollResilienceTest(target, "wp", { title: "Поцелуй Вампира", mod: 10, charLabel: "W",
    successText: "Устоял", failText: "Ступор до конца следующего Хода Вампира" });
  if (!test.success) {
    const { applyConditionWithDuration } = await import("./condition-effects.mjs");
    await applyConditionWithDuration(target, "dazed", { value: 1, unit: "rounds" });
  }
  return true;
}

/** Стадия 3: в боевой форме ещё +10 к S, T или A по выбору. */
export async function pickBattleForm(actor, item) {
  if (vampireStage(actor) < 3) return;
  const pick = await chooseOne("Боевая форма: ещё +10", [{ id: "s", label: "S +10" }, { id: "t", label: "T +10" }, { id: "ag", label: "A +10" }]);
  await item.setFlag(NS, BATTLE_FORM_FLAG, pick?.id ?? "s");
}

/** Стадии 4–5: изгнан из тела — без Жажды, Бесплотный (Стадия 5 — и Possession); повторно — вернулся. */
export async function vampireBanished(actor) {
  if (actor.getFlag(NS, NO_BODY_FLAG)) {
    const had = actor.items.filter(i => i.getFlag?.(NS, NO_BODY_FLAG)).map(i => i.id);
    if (had.length) await actor.deleteEmbeddedDocuments("Item", had);
    await actor.unsetFlag(NS, NO_BODY_FLAG);
    await postTestCard(actor, { title: `Вампир снова в теле — ${esc(actor.name)}`, lines: [`<div class="roll-threshold">Жажда вернулась; Бесплотность снята.</div>`] }, { sound: false });
    return undefined;
  }
  const stage = vampireStage(actor);
  await actor.setFlag(NS, NO_BODY_FLAG, true);
  const data = [];
  for (const id of [INCORPOREAL_ID, ...(stage >= 5 ? [POSSESSION_ID] : [])]) {
    const doc = await fromUuid(`Compendium.warhammer-dbc.traits.Item.${id}`).catch(() => null);
    if (!doc) continue;
    const d = doc.toObject();
    delete d._id;
    d.flags = { ...(d.flags ?? {}), [NS]: { ...(d.flags?.[NS] ?? {}), [NO_BODY_FLAG]: true } };
    data.push(d);
  }
  if (data.length) await actor.createEmbeddedDocuments("Item", data);
  await postTestCard(actor, { title: `Вампир без тела — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">Может быть призван как низший демон: выдан Incorporeal${stage >= 5 ? " и Possession" : ""}; Жажда временно не работает. Нажмите ещё раз, когда он обретёт тело.</div>`] }, { sound: false });
  return undefined;
}

/** 1 Жажды — Unnatural S/T/A +1 на срок Стадии. */
export async function thirstUnnatural(actor) {
  const stage = vampireStage(actor);
  if (stage < 1) return ui.notifications.warn("⚠️ Нужна Стадия Пакта 1 Вампира.") && "нет Стадии";
  const pick = await chooseOne("Жажда: Сверхъестественная Характеристика",
    ["s", "t", "a"].map(c => ({ id: c, label: `Unnatural ${CHAR_LABEL[c]} +1` })));
  if (!pick) return "отмена";
  const now = Number(game.time?.worldTime) || 0;
  const seconds = thirstUnnaturalSeconds(stage, actor.system?.corruptionBonus ?? actor.system?.characteristics?.cor?.bonus);
  const r = thirstUnnaturalRaise(actor.getFlag(NS, THIRST_UNNATURAL_FLAG), pick.id, { stage, now, seconds });
  if (!r.ok) return ui.notifications.warn(`⚠️ Unnatural ${CHAR_LABEL[pick.id]}: ${r.reason}.`) && r.reason;
  if (!(await spendResource(actor, "thirst", 1, { label: "Сверхъестественная Характеристика" }))) return "нет Жажды";
  await actor.setFlag(NS, THIRST_UNNATURAL_FLAG, r.flag);
  await postTestCard(actor, {
    title: `Жажда: Unnatural ${CHAR_LABEL[pick.id]} (+${r.n}) — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">1 Жажды потрачена. Unnatural ${CHAR_LABEL[pick.id]} теперь +${r.n} на ${Math.round(seconds / 60)} мин. игрового времени (${Math.round(seconds / 5)} Раундов) — снимется само.</div>`]
  }, { sound: false });
  return undefined;
}

/** Ход «Летоисчисления»: истёкший Unnatural за Жажду снять (лист пересчитается). */
export async function clearExpiredThirstUnnatural(actors, worldTime) {
  const { thirstUnnaturalPruned } = await import("../rules/vampire-thirst.mjs");
  for (const actor of actors ?? []) {
    const f = actor?.getFlag?.(NS, THIRST_UNNATURAL_FLAG);
    if (!f) continue;
    const next = thirstUnnaturalPruned(f, worldTime);
    if (next === f) continue;
    if (next) await actor.update({ [`flags.${NS}.-=${THIRST_UNNATURAL_FLAG}`]: null, [`flags.${NS}.${THIRST_UNNATURAL_FLAG}`]: next });
    else await actor.unsetFlag(NS, THIRST_UNNATURAL_FLAG);
  }
}
