// module/apps/wizard-undo.mjs
//
// Откат Этапов Мастера создания. Вернулись «Назад» и сменили Расу, Легион или
// Архетип — всё, что прежний выбор положил на лист (предметы, Навыки, Раны,
// Характеристики, опыт), снимается, и Этап применяется заново. Выдача идёт
// десятком путей (Механика, Таланты, импланты, броски), поэтому снимается не
// «по списку», а по разнице листа до и после Этапа.

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fieldsOf = src => foundry.utils.flattenObject({ system: src.system ?? {}, flags: src.flags ?? {} });

/**
 * Разница листа до и после Этапа (actor.toObject()).
 * shortcut: предметы, которые Этап удалил или изменил, не восстанавливаются —
 * у нового персонажа таких нет; понадобится — хранить их копии здесь же.
 */
export function stepChanges(before, after) {
  const old = new Set((before.items ?? []).map(i => i._id));
  const a = fieldsOf(before), b = fieldsOf(after);
  const fields = {};
  for (const path of Object.keys(b)) if (!same(a[path], b[path])) fields[path] = { from: a[path], to: b[path] };
  return { created: (after.items ?? []).map(i => i._id).filter(id => !old.has(id)), fields };
}

/** Значение поля без вклада Этапа; правку, сделанную уже после него, не теряет. */
export function undoneValue(cur, from, to) {
  if (same(cur, to)) return from;
  if ([cur, from, to].every(v => typeof v === "number")) return cur + from - to;
  if ([cur, from, to].every(Array.isArray)) {
    const has = (list, v) => list.some(x => same(x, v));
    return [...cur.filter(v => has(from, v) || !has(to, v)), ...from.filter(v => !has(to, v) && !has(cur, v))];
  }
  return cur;
}

/**
 * Снять с актора то, что записал stepChanges. Сперва предметы: их хуки удаления
 * сами возвращают часть чисел (Раны, Порчу), поэтому итог считается ДО удаления,
 * а пишется, когда лист улёгся (settle → actor.toObject()), — иначе вычлось бы дважды.
 */
export async function undoStep(actor, { created, fields }, settle) {
  const now = fieldsOf(actor.toObject());
  const ids = created.filter(id => actor.items.get(id));
  if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
  const left = fieldsOf(await settle());
  const update = {};
  for (const [path, { from, to }] of Object.entries(fields)) {
    const value = undoneValue(now[path], from, to);
    if (same(value, left[path])) continue;
    if (value === undefined) update[path.replace(/([^.]+)$/, "-=$1")] = null;
    else update[path] = value;
  }
  if (Object.keys(update).length) await actor.update(update);
}
