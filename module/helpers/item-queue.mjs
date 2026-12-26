// module/helpers/item-queue.mjs
// Очередь правок эффектов по предмету: сверка Механики (apps/mechanics.mjs::syncMechanicsEffects)
// и включение/выключение эффектов (apps/effects.mjs::syncItemEffectsDisabled) идут по одной.
// Параллельно они видели один снимок item.effects: снятие поддержания обнуляло эPR, сверка
// пересоздавала эффекты, а выключение правило уже удалённые id — «ActiveEffect … does not exist»
// обрывало цикл снятия, остальные силы оставались включёнными (аудит 25.12).

const runs = new Map();

/** Выполнить fn после всех уже поставленных в очередь работ этого предмета. */
export function queueByItem(item, fn) {
  const key = item?.uuid || item?.id;
  if (!key) return fn();
  const run = (runs.get(key) ?? Promise.resolve()).catch(() => {}).then(fn);
  runs.set(key, run);
  run.catch(() => {}).finally(() => { if (runs.get(key) === run) runs.delete(key); });
  return run;
}
