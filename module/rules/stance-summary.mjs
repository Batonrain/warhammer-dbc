// module/rules/stance-summary.mjs
// Стойка, База или Приём в двух строках: что даёт и чем за это платят. Числа
// берутся из тех же полей MELEE_STANCES / MELEE_BASES / MELEE_MANEUVERS, которыми
// пользуется расчёт атаки и защиты, поэтому подпись в ячейке или в списке окна
// атаки не может разойтись с тем, что посчитает бросок.
// Чего в полях нет (дистанция Отскока, «попадание за каждый Успех» — их держит
// код движения и бросков), лежит рядом в `summary` и сверяется тестом с текстом.

const num = n => `${n > 0 ? "+" : "−"}${Math.abs(n)}`;

/** @returns {{plus: Array<{name, num}>, minus: Array<{name, num}>, rule: string}} */
export function stanceSummary(stance = {}) {
  const plus = [], minus = [];
  const put = (name, n, good = n > 0) => { if (n) (good ? plus : minus).push({ name, num: num(n) }); };

  put("WS", stance.wsBonus);
  put("Уклонение", stance.dodgeBonus);
  put("Парирование", stance.parryBonus);
  const dodge = stance.targetDodgeMod ?? 0, parry = stance.targetParryMod ?? 0;
  if (dodge === parry) put("Избегание цели", dodge, dodge < 0);
  else {
    put("Уклонение цели", dodge, dodge < 0);
    put("Парирование цели", parry, parry < 0);
  }
  put("Удары по вам", stance.attackerMod, stance.attackerMod < 0);
  if (stance.reactionRule?.grantDefenseReaction)  put("Реакция", 1);
  if (stance.reactionRule?.loseReactionAtTurnEnd) put("Реакция", -1);

  // «Атака только при щите» уже подразумевает «без Натиска»: одной строки хватает.
  if (stance.noAttackWithoutShield) minus.push({ name: "Атака только при щите", num: "" });
  else {
    if (stance.noCharge) minus.push({ name: "Без Натиска", num: "" });
    if (stance.noRun)    minus.push({ name: "Без Бега", num: "" });
  }
  if (stance.actionType === "Полное действие") minus.push({ name: stance.actionType, num: "" });
  for (const [name, n] of stance.summary?.plus  ?? []) plus.push({ name, num: n });
  for (const [name, n] of stance.summary?.minus ?? []) minus.push({ name, num: n });

  // Полный текст нужен там, где у Стойки есть условие («если терять нечего…»):
  // у остальных он дословно повторил бы ячейку.
  const rule = stance.reactionRule || stance.noAttackWithoutShield ? stance.shortDesc || "" : "";
  return { plus, minus, rule };
}
