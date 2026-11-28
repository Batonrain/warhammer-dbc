// module/rules/library/legion-cultures.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Перебросы Культур Легионов и Орденов «раз за сцену или бой» (core-11 п.4.2,
//  Основная книга, «Черты Легионов» стр. 489–506). Условие — Культура
//  персонажа (`culture`, rules/legion-culture.mjs): своя у ордена или
//  перенятая чужая. Ограничитель «раз за сцену» — rules/legion-culture-reroll.mjs.
//
//  Переброс правила — тот же рисунок, что у Охотников на Ангелов
//  (library/yigori.mjs): в окне броска «лучший из 2», у защиты — кнопкой на
//  проваленной карточке (rules/defence-reroll.mjs).
//
//  Сужения, которых запись не умеет: «эти Навыки» Ультрамаринов и Несущих
//  Слово — это выданные Культурой специализации (Common Lore (War)…), а
//  область `skill:commonlore` ловит всю группу; разница — только в том, по
//  какой специализации бросают. Перебросы, привязанные к обстоятельствам,
//  которых система не знает (тест против опасностей среды, отмена траты Очка,
//  ритуалы с жертвой, атака из скрытности, общение с людьми) — в «Разобрать».
// ════════════════════════════════════════════════════════════════════════════

import { LEGION_CULTURE_LIMIT } from "../legion-culture-keys.mjs";

const reroll = (target, label) => ({ kind: "rollMode", target, mode: "keepBest", rolls: 2, limit: LEGION_CULTURE_LIMIT, label });

export const LEGION_CULTURE_RULES = [
  {
    // I Тёмные Ангелы, Ангелы Мщения, Сыны Медузы: «переброс любого броска
    // (атакующего или защитного) против другого Астартес один раз за сцену или бой».
    id: "legion.culture.vsAstartes",
    label: "Культура: переброс против Астартес",
    when: { culture: ["I", "I/vengeance", "X/sonsofmedusa"], targetIsAstartes: true },
    effects: [reroll("all", "Культура Легиона: против Астартес (раз за сцену)")]
  },
  {
    // XIII Ультрамарины: «один переброс теста на эти Навыки, Command, или Logic за сцену или бой».
    id: "legion.culture.ultramarines",
    label: "Культура Ультрамаринов: переброс",
    when: { culture: ["XIII"] },
    effects: ["skill:command", "skill:logic", "skill:commonlore", "skill:scholasticlore", "skill:forbiddenlore", "skill:linguistics"]
      .map(t => reroll(t, "Культура Ультрамаринов (раз за сцену)"))
  },
  {
    // XV Тысяча Сынов: «один переброс любого броска на Навыки Lore за сцену или бой».
    id: "legion.culture.thousandSons",
    label: "Культура Тысячи Сынов: переброс Lore",
    when: { culture: ["XV"] },
    effects: ["skill:commonlore", "skill:scholasticlore", "skill:forbiddenlore"]
      .map(t => reroll(t, "Культура Тысячи Сынов: Lore (раз за сцену)"))
  },
  {
    // XVII Несущие Слово: «один переброс теста на эти Навыки, Charm, или Deceive за сцену или бой».
    id: "legion.culture.wordBearers",
    label: "Культура Несущих Слово: переброс",
    when: { culture: ["XVII"] },
    effects: ["skill:charm", "skill:deceive", "skill:commonlore", "skill:forbiddenlore", "skill:linguistics"]
      .map(t => reroll(t, "Культура Несущих Слово (раз за сцену)"))
  },
  {
    // Красные Когти: «раз за сцену или бой перебросить любой тест S, T, или W».
    id: "legion.culture.redTalons",
    label: "Культура Красных Когтей: переброс S, T, W",
    when: { culture: ["X/redtalons"] },
    effects: ["basedon:s", "basedon:t", "basedon:wp"].map(t => reroll(t, "Культура Красных Когтей (раз за сцену)"))
  },
  {
    // Повелители Железа: «перебросить любой тест Lore, Tech-Use, или Medicae, чтобы что-то вспомнить».
    id: "legion.culture.ironLords",
    label: "Культура Повелителей Железа: переброс Lore, Tech-Use, Medicae",
    when: { culture: ["X/ironlords"] },
    effects: ["skill:commonlore", "skill:scholasticlore", "skill:forbiddenlore", "skill:techuse", "skill:medicae"]
      .map(t => reroll(t, "Культура Повелителей Железа (раз за сцену)"))
  },
  {
    // Рапторы: «один переброс теста на Survival за сцену или бой».
    id: "legion.culture.raptors",
    label: "Культура Рапторов: переброс Survival",
    when: { culture: ["XIX/raptors"] },
    effects: [reroll("skill:survival", "Культура Рапторов (раз за сцену)")]
  },
  {
    // Бранители: «один переброс теста на Stealth… за сцену или бой» (атака из скрытности — «Разобрать»).
    id: "legion.culture.revilers",
    label: "Культура Бранителей: переброс Stealth",
    when: { culture: ["XIX/revilers"] },
    effects: [reroll("skill:stealth", "Культура Бранителей (раз за сцену)")]
  }
];
