// module/rules/effects.mjs
//
// Реестр видов эффектов: перечень известных `kind` и обязательных полей у
// каждого. Применение эффектов появляется на этапе 2 плана вместе с конвейером
// теста; здесь пока только таблица, и она держится в согласии с
// docs/rules-format.md.

export const EFFECT_KINDS = {
  charBonus:   ["target", "value"],   // плюс к бонусу характеристики (Unnatural)
  charTotal:   ["target", "value"],   // плюс к значению характеристики
  rollBonus:   ["target", "value"],   // модификатор к тесту; auto:true — без галочки
  rollMode:    ["target", "mode", "rolls"], // несколько бросков с выбором
  penaltyMul:  ["target", "factor"],  // множитель штрафов, 0.5 = половина
  apBonus:     ["target", "value"],   // броня по локации или all
  damageBonus: ["target", "value"],   // плюс к урону
  damageDice:  ["target", "value"],   // замена формулы урона
  grantValue:  ["target", "value"],   // плюс к производному полю
  grantFlag:   ["target"],            // возможность по имени, см. rules/flags.mjs
  fearRating:  ["value"],             // берётся максимум, не сумма
  grantItem:   ["uuid"],              // выдать предмет; `qty` необязателен
  critRangeMod:["target", "side", "value"], // шире диапазон Крит. Успеха/Провала
  grantWeaponProp: ["target", "propKey"], // доп. Особое Свойство Оружия на эту атаку
  failDegMod:  ["target", "value"],   // доп. степени провала, если тест провален (wdbc-1rno)
  scriptTrigger: ["target", "side", "itemId", "entryId"], // автозапуск kind:"script" по исходу (wdbc-1rno)
  scriptAbility: ["itemId", "entryId"], // кнопка kind:"script" на панели ВОЗМОЖНОСТИ СЕЙЧАС (wdbc-suwp); на бросок не влияет
  autoSuccess: ["target"],            // галочка диалога «тест пройден автоматически» (Зверь — Survival в родном биоме, 19.11.2026)
  successMul:  ["target", "value"],   // галочка диалога «Успехи ×N» на успешном тесте (Кортекс Малагры ×3/×2, 20.11.2026)
  successAdd:  ["target", "value"],   // галочка диалога «+N Успехов» на успешном тесте (Повелители Ночи — ужасающая обстановка, 29.11.2026); markFlag — метка актора после успеха
  autoFail:    ["target"],            // тест провален без броска (Ослеплён — BS, wdbc-x1nz.2.89); `degrees` необязателен — минимум Провалов (Рог Чумоноса — 3)
  successDegMax: ["target", "value"], // потолок Успехов при Успехе (BONE-Head Огрина — тесты I)
  script:      ["code"]               // аварийный выход, см. docs/rules-format.md
};

export function isKnownEffectKind(kind) {
  return Object.hasOwn(EFFECT_KINDS, kind);
}
