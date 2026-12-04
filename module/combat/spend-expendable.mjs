/**
 * Расход разового боеприпаса-оружия (граната, взрывчатка): >1 — минус штука, иначе предмет удаляется.
 * Интегральная атака (flags.warhammer-dbc.integralAttack — часть тела или снаряжения: Взрыв Сердца
 * Кровавого Черепа, подрыв Жилета) не расходуется: её источник на месте, удалять нечего
 * (возврат QA тред #24 — удаление тянуло за собой само Сердце). Возвращает остаток.
 */
export async function spendExpendable(item) {
  const qty = Number(item.system?.quantity) || 1;
  if (item.getFlag?.("warhammer-dbc", "integralAttack") ?? item.flags?.["warhammer-dbc"]?.integralAttack) return qty;
  // Парное оружие Сердца/Жилета/Клыков у копий, взятых до встроенной атаки: удаление пары унесло бы сам предмет.
  const twinOf = item.flags?.["warhammer-dbc"]?.twinOf;
  const source = twinOf ? item.parent?.items?.get?.(twinOf) : null;
  if (source && ["bloodskullHeart", "demolitionVest", "silverFangs"].some(k => source.flags?.["warhammer-dbc"]?.[k])) return qty;
  if (qty > 1) {
    await item.update({ "system.quantity": qty - 1 });
    return qty - 1;
  }
  await item.delete();
  return 0;
}
