// module/rules/ship-survey.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Оценка, обследование и добыча (Книга Пустоты v4, гл. VIII «Оценка и
//  обследование», «Добыча»; уровни Изобилия — гл. XV «Ресурсы»).
// ════════════════════════════════════════════════════════════════════════════

/** Таблица Изобилия ресурсов: верхняя граница числа → уровень. */
export const ABUNDANCE_LEVELS = [
  { max: 15, label: "Минимальное", extractMod: -20 },
  { max: 40, label: "Ограниченное", extractMod: -10 },
  { max: 65, label: "Обширное", extractMod: 0 },
  { max: 85, label: "Значительное", extractMod: 0 },
  { max: 98, label: "Крупное", extractMod: 10 },
  { max: Infinity, label: "Изобильное", extractMod: 10 }
];

/** Уровень Изобилия по числу (что видно с орбиты); 0 и меньше — исчерпан. */
export function abundanceLevel(value) {
  const v = Number(value) || 0;
  if (v <= 0) return { label: "Исчерпан", extractMod: null };
  return ABUNDANCE_LEVELS.find(l => v <= l.max);
}

/** Тесты разведки: модификатор и что даёт Успех. */
export const SURVEY_TESTS = {
  systemScan:   { label: "Сканирование системы", test: "Scrutiny(P) + DT", mod: 0, time: "1d5 ч",
    perSuccess: "один элемент системы, жизнь на планетах или источник вокс-трафика" },
  deepSurvey:   { label: "Разведка недр (Активная авгурия)", test: "Scrutiny(P) + DT", mod: 0,
    perSuccess: "первый Успех — ресурс тела, каждый следующий — ещё ресурс или уровень Изобилия" },
  anomalyRemote:{ label: "Изучение аномалии издалека", test: "Scrutiny(P) + DT", mod: -10, time: "раз в сутки",
    perSuccess: "первый Успех — категория аномалии, каждый следующий — подтверждение или опровержение слуха" }
};

/** Добыча за сутки: Trade (Earthworks)(I) + модификатор Изобилия; Грузов = Успехов. */
export function extractionDay(abundance, { success, degrees }) {
  const lvl = abundanceLevel(abundance);
  if (lvl.extractMod === null) return { cargo: 0, exhausted: true };
  return { cargo: success ? Math.max(1, Number(degrees) || 0) : 0, exhausted: false };
}

/** Модификатор теста добычи по Изобилию (null — исчерпан). */
export const extractionMod = abundance => abundanceLevel(abundance).extractMod;

/** Истощение: −1d5 Изобилия за каждый добытый Груз. Броски передаются массивом d5. */
export function depleteAbundance(abundance, d5rolls = []) {
  const left = (Number(abundance) || 0) - d5rolls.reduce((s, r) => s + (Number(r) || 0), 0);
  return Math.max(0, left);
}
