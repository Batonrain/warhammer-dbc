// module/combat/elite-api/possessed.mjs
// Помощники скриптов кнопок Талантов Одержимого (справка Аудита «зонтики 04.12», core стр. 130).
// Всё, что экспортировано в API, видно коду kind:"script"-записей Конструктора по имени ключа
// (module/apps/item-script.mjs → ELITE_SCRIPT_API). Модуль грузится лениво, в момент нажатия.

export const API = {
  // Switch / Подменить: тело — другой душе, раз в Ход (combat/body-control.mjs)
  usePossessedSwitch: async (...args) => (await import("../body-control.mjs")).useSwitch(...args)
};
