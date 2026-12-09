// module/rules/damage-undo.mjs
// ════════════════════════════════════════════════════════════════════════
//  «Откатить урон (ГМ)» — чистая часть (Sahara 596-r13, 62-6d8b п.4).
//
//  За Гранью Человека может аннулировать карточку переброса атаки уже после
//  того, как по ней нанесли урон. Перед первым попаданием с карточки
//  applyDamageToActor кладёт на цель снимок «до» (Раны, Усталость, счётчик
//  «потеряно после Первой Помощи», метка смерти, список эффектов) под id
//  карточки. Когда карточку аннулируют, считается ОТКАТ: разница «до → сейчас»
//  и эффекты, появившиеся после снимка. Он замораживается в карточке ГМу —
//  кнопка применяет ровно его, поверх того, что случилось потом: урон других
//  атак и новые эффекты после карточки не трогаются (ревью 30.11).
//  Обвязка с Foundry — module/combat/damage-undo.mjs.
//
//  [допущение] Откатываются Раны (вкл. Критические и аблативные), Усталость,
//  счётчик Первой Помощи, метка смерти и новые эффекты (Состояния).
//  Повреждения брони/предметов (Коррозия, заряды аблативных модов), уровень
//  уже висевшего Состояния и броски по таблице Критических Эффектов,
//  сделанные позже отдельными кнопками, откатывает ГМ сам. У Орды и Техники
//  (Численность, Структура) снимка чисел нет — карточка просит откатить их
//  вручную.
// ════════════════════════════════════════════════════════════════════════

/** Флаг актора: { [id карточки атаки]: снимок }. */
export const DAMAGE_UNDO_FLAG = "damageUndo";
/** Сколько последних карточек помнит актор. */
export const DAMAGE_UNDO_KEEP = 8;

const num = v => Number(v) || 0;
const hasWounds = system => !!system?.wounds && typeof system.wounds === "object";

/**
 * Снимок состояния цели до первого попадания с карточки.
 * Без Ран (Орда, Техника) — только отметка manual: числа ГМ откатывает сам.
 * @param {object} system actor.system
 * @param {{effectIds?:string[], deceased?:boolean, at?:number}} extra
 */
export function damageUndoSnapshot(system, { effectIds = [], deceased = false, at = 0 } = {}) {
  const effects = [...new Set((effectIds ?? []).map(String))];
  if (!hasWounds(system)) return { manual: true, effects, at: num(at) };
  const w = system.wounds;
  return {
    wounds: { value: num(w.value), critical: num(w.critical), ablative: num(w.ablative), firstAidUsed: !!w.firstAidUsed,
      lostSinceFirstAid: typeof w.lostSinceFirstAid === "number" ? w.lostSinceFirstAid : null },
    fatigue: num(system?.fatigue?.value),
    deceased: !!deceased,
    effects,
    at: num(at)
  };
}

/**
 * Новая запись флага: снимок по карточке кладётся только один раз (второе
 * попадание той же карточки — Очередь, Залп — не сдвигает точку отката);
 * старше DAMAGE_UNDO_KEEP карточек — забываются. null — флаг не менять.
 */
export function withDamageUndo(map, messageId, snapshot, keep = DAMAGE_UNDO_KEEP) {
  if (!messageId || !snapshot) return null;
  const cur = (map && typeof map === "object") ? map : {};
  if (cur[messageId]) return null;
  const entries = Object.entries({ ...cur, [messageId]: snapshot })
    .sort((a, b) => num(b[1]?.at) - num(a[1]?.at))
    .slice(0, Math.max(1, keep));
  return Object.fromEntries(entries);
}

/** Эффекты, появившиеся после снимка (по id). */
export function effectsSinceSnapshot(effects, snapshot) {
  const before = new Set(snapshot?.effects ?? []);
  return [...(effects ?? [])].filter(e => e?.id && !before.has(String(e.id)));
}

/**
 * Откат, замороженный в момент аннулирования: разница «снимок → сейчас»
 * и эффекты после снимка.
 * @returns {{manual?:boolean, delta?:object, unsetDeceased?:boolean, effectIds:string[], effectNames:string[]}}
 */
export function damageUndoPlan(system, snapshot, newEffects = [], { deceased = false } = {}) {
  const effectIds = newEffects.map(e => String(e.id));
  const effectNames = newEffects.map(e => e.name).filter(Boolean);
  if (snapshot?.manual || !hasWounds(system) || !snapshot?.wounds) return { manual: true, effectIds, effectNames };
  const w = system.wounds;
  const was = snapshot.wounds;
  const lostNow = typeof w.lostSinceFirstAid === "number" ? w.lostSinceFirstAid : null;
  return {
    delta: {
      value: num(was.value) - num(w.value),
      critical: num(was.critical) - num(w.critical),
      ablative: num(was.ablative) - num(w.ablative),
      fatigue: num(snapshot.fatigue) - num(system?.fatigue?.value),
      lostSinceFirstAid: (lostNow != null && was.lostSinceFirstAid != null) ? was.lostSinceFirstAid - lostNow : 0,
      firstAidUsed: !!was.firstAidUsed
    },
    unsetDeceased: !snapshot.deceased && !!deceased,
    effectIds, effectNames
  };
}

/** Правка актора по плану: разница прибавляется к ТЕКУЩИМ числам. null — числа не трогать. */
export function damageUndoUpdate(system, plan) {
  if (!plan?.delta || !hasWounds(system)) return null;
  const d = plan.delta;
  const w = system.wounds;
  const upd = {};
  if (d.value) upd["system.wounds.value"] = num(w.value) + d.value;
  if (d.critical) upd["system.wounds.critical"] = Math.max(0, num(w.critical) + d.critical);
  if (d.ablative) upd["system.wounds.ablative"] = Math.max(0, num(w.ablative) + d.ablative);
  if (d.fatigue) upd["system.fatigue.value"] = Math.max(0, num(system?.fatigue?.value) + d.fatigue);
  if (d.lostSinceFirstAid && typeof w.lostSinceFirstAid === "number") {
    upd["system.wounds.lostSinceFirstAid"] = Math.max(0, w.lostSinceFirstAid + d.lostSinceFirstAid);
  }
  if (d.value || d.critical) {
    // Откат Ран — не новая потеря: счётчик Первой Помощи не растёт, прежнее «помощь оказана» возвращается.
    upd["system.wounds.firstAidUsed"] = d.firstAidUsed;
    if (upd["system.wounds.lostSinceFirstAid"] === undefined && typeof w.lostSinceFirstAid === "number") {
      upd["system.wounds.lostSinceFirstAid"] = w.lostSinceFirstAid;
    }
  }
  if (plan.unsetDeceased) upd["flags.warhammer-dbc.-=deceased"] = null;
  return Object.keys(upd).length ? upd : null;
}

/** Строка карточки: что вернёт откат. */
export function damageUndoSummary(plan) {
  if (!plan) return "";
  const parts = [];
  if (plan.manual) parts.push("Численность/Структуру откатите вручную");
  const d = plan.delta ?? {};
  const sg = v => (v > 0 ? `+${v}` : `${v}`);
  if (d.value) parts.push(`Раны ${sg(d.value)}`);
  if (d.critical) parts.push(`Крит. Раны ${sg(d.critical)}`);
  if (d.ablative) parts.push(`аблативные ${sg(d.ablative)}`);
  if (d.fatigue) parts.push(`Усталость ${sg(d.fatigue)}`);
  if (plan.unsetDeceased) parts.push("снять метку смерти");
  if (plan.effectNames?.length) parts.push(`снять: ${plan.effectNames.join(", ")}`);
  return parts.join("; ");
}

/** Есть ли что откатывать числами/эффектами. */
export function damageUndoHasWork(plan) {
  if (!plan) return false;
  const d = plan.delta ?? {};
  return !!(plan.manual || plan.unsetDeceased || plan.effectIds?.length
    || d.value || d.critical || d.ablative || d.fatigue || d.lostSinceFirstAid);
}
