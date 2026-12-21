// module/helpers/effect-overrides-submit.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Форма листа не должна записывать в базу то, что добавил ActiveEffect.
//
//  ЧТО СЛУЧАЛОСЬ. Поле «максимум» на листе (Очки Судьбы в шапке, Реакции на
//  вкладке Бой) показывает ИТОГ — базу плюс прибавки эффектов: Эльданар даёт
//  +1 к максимуму Судьбы (Конструктор, kind:"poolMax"), Эльдарское Тело — +1
//  Реакцию (эффект на system.reactions.max). Лист шлёт ВСЮ форму на каждое
//  изменение любого поля (submitOnChange), и итог уходил в базу. Следующий
//  пересчёт добавлял прибавку уже к новой базе — и так на каждую правку:
//  к концу создания персонажа набегало 98 Реакций.
//
//  Foundry v1 (ActorSheet._getSubmitData) такие поля из отправки вычёркивала;
//  ActorSheetV2 в v14 этого больше не делает (applications/api/document-sheet.mjs,
//  _prepareSubmitData), поэтому чистит сам лист системы.
//
//  КАК. Для каждого поля, которое тронул эффект (actor.overrides) и которое
//  пришло из формы: из присланного числа вычитается прибавка эффектов
//  (итог − база). Поле не трогали — база остаётся прежней. Игрок вписал новый
//  итог — в базу ляжет «новый итог − прибавка», и на листе будет ровно то
//  число, которое он вписал. Это же чинит уже накопленное: впишите в поле
//  правильный итог (например 2 Реакции у эльдара) — база станет 1.
//  Не число (или эффект не числовой) — поле просто не отправляется, как в v1.
// ════════════════════════════════════════════════════════════════════════════

/** Плоские пути всех листьев объекта: { a: { b: 1 } } → ["a.b"]. */
function leafPaths(obj, prefix = "", out = []) {
  for (const [k, v] of Object.entries(obj ?? {})) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) leafPaths(v, path, out);
    else out.push(path);
  }
  return out;
}

function getPath(obj, path) {
  return path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

function toNumber(v) {
  if (v === null || v === undefined || v === "") return NaN;
  return Number(v);
}

/** Счётчики боя, которые меняет не форма, а сам бой: списание ОД, Реакции, сброс в начале Хода. */
const COMBAT_COUNTERS = ["system.actionPoints.value", "system.reactions.value"];

/**
 * Лист шлёт всю форму на правку любого поля и перерисовывается до секунды: в это окно в ней лежит старое
 * число ОД, и правка, скажем, Стойки возвращала уже потраченные ОД (или стирала выданные в начале Хода).
 * Счётчик уходит в базу, только если правили его самого.
 */
export function dropStaleCombatCounters(formObject, changedName) {
  for (const path of COMBAT_COUNTERS) if (path !== changedName) delete formObject[path];
  return formObject;
}

/**
 * Снимает прибавки ActiveEffect с полей плоского объекта отправки формы.
 * Мутирует formObject и возвращает его же.
 *
 * @param {object} formObject  плоский объект формы (name → значение)
 * @param {Actor}  actor       актор листа (нужны overrides, подготовленные данные и _source)
 */
export function stripEffectOverrides(formObject, actor) {
  if (!formObject || !actor?.overrides) return formObject;
  for (const path of leafPaths(actor.overrides)) {
    if (!Object.prototype.hasOwnProperty.call(formObject, path)) continue;
    const submitted = toNumber(formObject[path]);
    const prepared  = toNumber(getPath(actor, path));
    const source    = toNumber(getPath(actor._source, path));
    if ([submitted, prepared, source].every(Number.isFinite)) {
      formObject[path] = submitted - (prepared - source);
    } else {
      delete formObject[path];
    }
  }
  return formObject;
}
