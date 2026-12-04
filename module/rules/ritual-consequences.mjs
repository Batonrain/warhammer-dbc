// module/rules/ritual-consequences.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Последствия ритуала на лист (core-8 п.1.3, гл. VI стр. 395–420) — чистые
//  функции без Foundry: кто участник, на кого можно центрировать Цену Ошибки,
//  какую Порчу кладёт строка «Цена», какие кнопки даёт строка Отвращения.
//  Сами кнопки и их обработчик — combat/psy-phen-fx.mjs (тот же приём, что у
//  Феноменов психосил: кнопка делает ровно то, что написано в строке книги).
// ════════════════════════════════════════════════════════════════════════════

/**
 * Участники ритуала: главный Ритуалист и ассистенты, у которых найден актор.
 * Негодный ассистент (не прошёл требования) в бросок не входил, но Цену платит
 * как участник — книга пишет «все участники», а не «все годные».
 * @returns {{uuid:string, name:string, actor:object, lead:boolean}[]}
 */
export function ritualParticipants(actor, assistantList = []) {
  const out = [];
  const seen = new Set();
  const push = (a, lead) => {
    const uuid = a?.uuid || "";
    if (!a || (uuid && seen.has(uuid))) return;
    if (uuid) seen.add(uuid);
    out.push({ uuid, name: a.name || "", actor: a, lead });
  };
  push(actor, true);
  for (const r of assistantList || []) push(r?.actor, false);
  return out;
}

/**
 * Книга разрешает центрировать выброс на ассистенте: «Главный Ритуалист может
 * выбрать центрировать его на себе или одном из ассистентов (после броска)».
 * Без этой оговорки в тексте Цены Ошибки — только на Ритуалиста.
 */
export function failureCentersOnAssistant(text) {
  return /центрир\S*\s+его\s+на\s+себе\s+или\s+одном\s+из\s+ассистентов/i.test(String(text ?? ""));
}

/**
 * «За каждый Провал на тесте вызывается один Феномен Варпа» (Ритуал Окна в
 * Будущее, Третий Глаз Рау'Кереса): бросков столько, сколько Провалов.
 */
export function failureEachPhenomenon(text) {
  return /За\s+каждый\s+Провал\s+на\s+тесте\s+вызывается\s+один\s+Феномен/i.test(String(text ?? ""));
}

/**
 * Порча из строки Цены (или Цены Ошибки):
 *   «Все участники, имеющие меньше Cor 60, получают +1d5 Порчи до максимума в 60» →
 *     { formula:"1d5", cap:60, eligibleMax:0, who:"all" };
 *   «Ритуалист получает 1 Порчи до максимума в Cor 60» → { formula:"1", cap:60, who:"ritualist" };
 *   «Все ритуалисты с Cor 1-75 получают 1d5 Порчи» → { formula:"1d5", cap:0, eligibleMax:75, who:"all" }.
 * cap — потолок и одновременно порог: у кого Порча уже не ниже, ничего не получает.
 * eligibleMax — только порог («с Cor 1-75»): кто выше, не получает, но и предела нет.
 * @returns {{formula:string, cap:number, eligibleMax:number, who:"all"|"ritualist"}|null}
 */
export function parseCostCorruption(text) {
  const src = String(text ?? "");
  const m = src.match(/\+?\s*(\d+d\d+|\d+)\s+Порчи/i);
  if (!m) return null;
  const tail = src.slice(m.index + m[0].length, m.index + m[0].length + 40);
  const capM = tail.match(/^\s*до\s+максимума\s+в\s+(?:Cor\s*)?(\d+)/i);
  const head = src.slice(0, m.index);
  const eligM = head.match(/с\s+Cor\s+1\s*[-–]\s*(\d+)/i);
  const lessM = head.match(/меньше\s+Cor\s+(\d+)/i);
  const sentence = head.slice(head.lastIndexOf(".") + 1);
  // \b на кириллице не работает — граница слова руками.
  const who = /(?:^|\s)Все\s+(участники|ритуалисты)/i.test(sentence) ? "all" : "ritualist";
  const cap = capM ? Number(capM[1]) : (lessM ? Number(lessM[1]) : 0);
  return { formula: m[1], cap, eligibleMax: eligM ? Number(eligM[1]) : 0, who };
}

/**
 * Сколько Порчи реально ляжет: потолок cap (у кого уже не ниже — 0) и порог
 * eligibleMax (выше порога — 0). Порча не выше 100 в любом случае.
 */
export function cappedCorruptionGain(current, rolled, { cap = 0, eligibleMax = 0 } = {}) {
  const cur = Number(current) || 0;
  const add = Math.max(0, Number(rolled) || 0);
  if (eligibleMax && cur > eligibleMax) return 0;
  const ceil = cap ? Math.min(cap, 100) : 100;
  if (cur >= ceil) return 0;
  return Math.min(ceil, cur + add) - cur;
}

/**
 * Кнопки строки Отвращения Варпа (стр. 395): Насмешка — 1d5 Порчи; Сражён —
 * попадание 2d10 E, Pen 2, Warp Weapon, нельзя Избегать, сквозь силовые щиты,
 * и 1d10 Порчи. Остальные строки — сцена ГМа (демон, Одержимость), кнопок нет.
 * Формат записей — как у psy-phen-fx.mjs (kind cor/damage, who:"self").
 */
export function aversionFx(row) {
  switch (row?.key) {
    case "mockery":
      return [{ kind: "cor", formula: "1d5", who: "self", source: "Отвращение Варпа: Насмешка", satSource: "aversion" }];
    case "smitten":
      return [
        { kind: "damage", formula: "2d10", who: "self", pen: 2, damageType: "energy", warp: true,
          ignoreShield: true, rollLocation: true, name: "Отвращение Варпа: Сражён",
          label: "2d10 E, Pen 2, Warp Weapon (без Избегания, сквозь силовые щиты)" },
        { kind: "cor", formula: "1d10", who: "self", source: "Отвращение Варпа: Сражён", satSource: "aversion" }
      ];
    default: return [];
  }
}
