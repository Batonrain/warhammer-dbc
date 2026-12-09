// module/rules/noosphere.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Подключение к Ноосфере (книга стр. 369, core-7 п.4): «Для использования
//  Техночудес персонаж должен быть подключен к Ноосфере… без него Техночудо
//  не сработает». Подключение даёт «Ноосферное Подключение Имплантов
//  Механикум или Ноосферный Фид Лат Скитарии» (стр. 367).
//
//  Поле — system.noosphereConnected (тумблер на вкладке ТЕХ). Его умолчание
//  false, поэтому у кого есть чем подключаться, тумблер включается сам:
//  при получении такого предмета, при создании актора с ним и однократной
//  миграцией уже играющих (migrations/noosphere-connect.mjs). Выключить его
//  можно руками — ГМ так отмечает глушение или Когнитивную Пустошь.
//  Модуль чистый.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";

/** Чем подключаются к Ноосфере: [тип предмета или null — любой, имя]. */
export const NOOSPHERE_CONNECTORS = [
  ["trait",  "Mechanicum Implants"],   // Черта «Импланты Механикум» (элитные архетипы)
  ["implant", "Noospheric Uplink"],    // имплант «Ноосферное Подключение»
  [null,      "Skitarii War Plate"]    // Латы Скитарии (броня и имплант в паках)
];

/** Даёт ли предмет подключение к Ноосфере. */
export function isNoosphereConnector(item) {
  return NOOSPHERE_CONNECTORS.some(([type, name]) => (!type || item?.type === type) && itemHasName(item, name));
}

/** Есть ли среди предметов чем подключиться. */
export function hasNoosphereConnector(items) {
  return [...(items ?? [])].some(isNoosphereConnector);
}

/** Нужно ли включить тумблер: есть чем подключаться, а он выключен. */
export function needsNoosphereConnect(actor) {
  return !actor?.system?.noosphereConnected && hasNoosphereConnector(actor?.items);
}
