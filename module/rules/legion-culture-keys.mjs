// module/rules/legion-culture-keys.mjs
// Ключи переброса Культуры Легиона (core-11 п.4.2) отдельным модулем без
// импортов: их читают и данные правил (library/legion-cultures.mjs, в графе
// источников правил), и ограничитель (rules/legion-culture-reroll.mjs, тянет
// roll-mods.mjs) — общий импорт замкнул бы круг загрузки.
export const LEGION_CULTURE_LIMIT = "legionCulture";
export const LEGION_CULTURE_USAGE = "legion.cultureReroll";
