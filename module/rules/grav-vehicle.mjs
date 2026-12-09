// module/rules/grav-vehicle.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Grav по технике (стр. 167): «При попадании в технику, та получает Размер×2
//  непоглощаемого урона в Шасси и ее SPD падает до 0 на 1 Раунд; При попадании
//  в Шагоходы, Скиммеры, или Самолеты, пилот должен пройти тест на
//  Operate(A)–10 (с модификатором Маневренности) за каждое попадание, или
//  машина Опрокидываются, терпит Крушение, или входит в Пике соответственно.
//  Цели Размером 4+ иммунны к этому свойству».
//
//  Урон идёт в Структуру, как непоглощаемый урон Ходовой (тот же путь, что
//  провал Трудного Ландшафта, .wh-vehicle-track-dmg-btn). SPD 0 — метка
//  flags.warhammer-dbc.gravStoppedUntil (worldTime конца Раунда), её читает
//  rules/vehicle.mjs::prepareVehicleDerived (gravStopped). Тест пилота —
//  подсказкой с готовым модификатором: кто пилот, решает экипаж.
//
//  Чистый модуль.
// ════════════════════════════════════════════════════════════════════════════

export const GRAV_STOP_FLAG = "gravStoppedUntil";
const PILOT_TEST = { walker: "Опрокидывается", skimmer: "терпит Крушение", plane: "входит в Пике" };

/**
 * Что делает попадание Грава по машине.
 * @returns {{immune:boolean, size:number, damage:number, pilotFail:string|null, pilotMod:number}}
 */
export function gravVehicleEffect(vehicle) {
  const size = Math.max(0, Number(vehicle?.system?.size) || 0);
  if (size >= 4) return { immune: true, size, damage: 0, pilotFail: null, pilotMod: 0 };
  const type = vehicle?.system?.derived?.chassisType ?? vehicle?.system?.chassis?.type ?? "";
  const pilotFail = PILOT_TEST[type] ?? null;
  const pilotMod = -10 + (Number(vehicle?.system?.derived?.manoeuvreMod) || 0);
  return { immune: false, size, damage: size * 2, pilotFail, pilotMod };
}

/** Стоит ли машина под Гравом в момент now (worldTime). */
export function gravStopped(flags, now) {
  const until = Number(flags?.["warhammer-dbc"]?.[GRAV_STOP_FLAG]) || 0;
  return until > 0 && Number(now) < until;
}
