// module/rules/infamy-boost.mjs
// ════════════════════════════════════════════════════════════════════════════
//  УСИЛЕНИЕ ЗА ОЧКИ БЕСЧЕСТИЯ — ДО БРОСКА (стр. 438; core-10 п.3, вопрос 25 и
//  одобренный макет Сергея 28.11.2026). «Усиление: персонаж получает бонус +10
//  на любой тест Характеристики или Навыка. Нужно указывать перед броском»;
//  можно несколько Очков («потратить три Очка… чтобы дать тесту +30»).
//  Поле «Усиление» (select name="infamyBoost") в окне теста (sheets/actor-sheet.mjs)
//  и атаки (sheets/attack/dialog.mjs); списание — в момент броска. Покровительство
//  Тзинча Усиление запрещает (rules/patron-infamy.mjs). Пункт «+10» после броска у
//  Бесчестия снят (hooks.mjs); у Судьбы и Боли он остаётся.
// ════════════════════════════════════════════════════════════════════════════

export const INFAMY_BOOST_STEP = 10;

/** Персонаж платит Очками Бесчестия (Хаосит, не Друкхари с Болью) — поле есть, пункта «+10» нет. */
export const usesInfamyBoostField = actor => actor?.system?.alignment === "heretic" && actor?.system?.race !== "drukhari";

/** Надбавка к Порогу за n Очков. */
export const infamyBoostBonus = n => Math.max(0, Math.trunc(Number(n) || 0)) * INFAMY_BOOST_STEP;

/** Варианты списка 0…pool. */
export const infamyBoostOptions = pool => Array.from({ length: Math.max(0, Math.trunc(Number(pool) || 0)) + 1 }, (_, i) => i);
