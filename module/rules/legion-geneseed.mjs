// module/rules/legion-geneseed.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Мутации геносемени Легионов (Основная книга, «Легионы», core-11 п.4,
//  «Разобрать» → мелкий остаток по слову Сергея 29.11). Текст — constants/
//  legions.mjs, поле geneseed. Здесь — то, что система считает сама:
//   • VII Имперские Кулаки, «Бископея — +5 Ран» — к максимуму Ран (тем же
//     каналом поправок, что Саркофаг и Крепкое Телосложение, rules/character.mjs);
//   • IV Железные Воины, «Бископея/Оолитическая Почка — +20 на операции
//     бионики, ×4 восстановление» — тест установки бионики пациенту +20,
//     адаптация вчетверо короче (sheets/tabs/healing.mjs::resolveBionicTest).
//  «Ухо Лимана — +20 к слуху» (III) — правило данными в rules/library/
//  legion-cultures.mjs (testSense: hearing).
//  Легион — по Геносемени (geneSeed.legion), как у предиката geneSeedLegion.
//  Чистый модуль.
// ════════════════════════════════════════════════════════════════════════════

const legionOf = actor => String(actor?.system?.geneSeed?.legion ?? "");

/**
 * Черты, которые даёт само геносемя при «Применить Легион» (apps/races.mjs::applyLegion):
 * VIII Повелители Ночи и их ордена («Как у Повелителей Ночи»), «Оккулоб — Dark Sight».
 */
export function geneseedTraitGrants(actor) {
  return legionOf(actor) === "VIII" ? ["Dark Sight"] : [];
}

// ── XIV «Отмеченный» (Основная книга, «Легионы», проклятье Гвардии Смерти) ──
// «Если у вас нет Покровительства Нургла, вы должны бросать на заражение обычными
// болезнями, несмотря на свой иммунитет к ним – если вы проваливаете тест против
// заражения, бросьте 1d100 – на 7 (1-7, если это сверхъестественная болезнь) вы
// заражаетесь Чумой Разрушения». Проклятье одно на легион и его ордена.
export const DESTRUCTION_PLAGUE_ID = "OgzxD5NPwY6Lmkfi";

/** Действует ли на актора «Отмеченный» XIV (Гвардия Смерти без Покровительства Нургла). */
export function markedByNurgle(actor) {
  return legionOf(actor) === "XIV" && String(actor?.system?.patronGod ?? "") !== "nurgle";
}

/** Бросок 1d100 после проваленного заражения: Чума Разрушения? Обычная болезнь — ровно 7, иная — 1–7. */
export function destructionPlagueHit(roll, { supernatural = false } = {}) {
  const r = Number(roll) || 0;
  return supernatural ? r >= 1 && r <= 7 : r === 7;
}

/** Насильники (III): «Венец Чувственности» — ключ метки «до конца своего следующего Хода». */
export const CROWN_OF_SENSATION_KEY = "crownOfSensation";

/** Насильник ли (Культура ордена Насильников III, вкл. перенятую). */
export function isViolator(actor, cultureKey) {
  return cultureKey === "III/violators";
}

/** Венец по движению: «с начала своего Хода подвигался больше, чем на A.b+1 м». */
export function crownByMove(actor, meters) {
  const ab = Number(actor?.system?.characteristics?.ag?.bonus) || 0;
  return Number(meters) > ab + 1;
}

/** Поправки максимума Ран от геносемени: [{ label, value }]. */
export function geneseedWoundsMods(actor) {
  return legionOf(actor) === "VII" ? [{ label: "Бископея (Имперские Кулаки)", value: 5 }] : [];
}

/** Операция бионики пациенту: { mod, recoveryDiv, label } или null. */
export function geneseedBionicSurgery(patient) {
  // XIII Серебряные Черепа: «химерическое геносемя Жиллимана и Пертурабо» — тот же текст.
  const silver = legionOf(patient) === "XIII" && String(patient?.system?.geneSeed?.chapter ?? "") === "silverskulls";
  return legionOf(patient) === "IV" || silver
    ? { mod: 20, recoveryDiv: 4, label: silver ? "Химерическое геносемя (Серебряные Черепа)" : "Оолитическая Почка (Железные Воины)" } : null;
}

/**
 * Строки бонусов ордена в окне Хирургеона (М3В, контракт UI 26.12): пациент с
 * Оолитической Почкой / химерическим геносеменем — +20 и восстановление ×4;
 * Культура Консорциума — Преимущество на работу с геносеменем.
 * @param {string} cultureKey — rules/legion-culture.mjs::cultureKeyOf(actor)
 */
export function surgeonOrderPerks(actor, cultureKey = "") {
  const out = [];
  const b = geneseedBionicSurgery(actor);
  if (b) out.push({ label: `${b.label}: установка бионики`, value: `+${b.mod}` },
                  { label: "Восстановление", value: `×${b.recoveryDiv} быстрее` });
  if (cultureKey === "III/consortium") out.push({ label: "Консорциум: работа с Геносеменем", value: "Преимущество" });
  return out;
}
