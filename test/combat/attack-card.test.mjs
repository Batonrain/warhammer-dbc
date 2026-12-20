// test/combat/attack-card.test.mjs
//
// Фаза 7 конвейера: сборка карточки чата. Модуль ничего не считает, не бросает
// кубы и не читает документы Foundry — на вход приходят уже посчитанные числа,
// на выход идёт HTML.
//
// Числа карточки как таковые проверяет test/combat/attack-parity.test.mjs
// (сквозной прогон настоящей атаки); здесь — что из этих чисел собирается.
//
// Заглушка Foundry здесь по-прежнему НЕ нужна, и это свойство файла: карточка
// собирается из готовых чисел, документов не читает. Переезд на общий сборщик
// (wdbc-ec0r) её было потребовал — esc в helpers/utils.mjs звал
// foundry.utils.escapeHTML без запасного пути, — но чинить это импортом
// заглушки в каждый такой тест значило бы расплатиться правилом проекта за
// одну строчку. Запасной путь добавлен в сам esc.

import { describe, it, expect } from "vitest";
import { attackCard, jamCard } from "../../module/combat/attack-card.mjs";

/** Минимальная карточка: попадание болтера в торс. */
const base = {
  actorName: "Стрелок", weaponName: "Болтер", wp: {},
  threshold: 45, rv: 23, modeLine: "Одиночный", hit: true, deg: 3,
  hitsCount: 1, hits: [{ total: 11, loc: "Торс" }],
  hitLocLabel: "Торс", locRoll: 32, dtLabel: "Взрывной", pen: 4
};

const card = extra => attackCard({ ...base, ...extra });

describe("карточка атаки", () => {
  it("шапка, порог, бросок и исход", () => {
    const html = card();
    expect(html).toContain("Болтер");
    expect(html).toContain("<b>45</b>");
    expect(html).toContain("<b>23</b>");
    expect(html).toContain("Попадание — 3 степени");
    expect(html).toContain("Место попадания: <b>Торс</b> (32)");
  });

  it("промах не печатает ни места попадания, ни защиты, ни урона", () => {
    const html = card({ hit: false, deg: 2, hits: [], hitsCount: 0 });
    expect(html).toContain("Промах — 2 степени");
    expect(html).not.toContain("Место попадания");
    expect(html).not.toContain("Защита цели");
    expect(html).not.toContain("Применить урон");
  });

  it("строка попадания печатает добавочные кубы, выгорание и штраф мульти-удара", () => {
    const html = card({
      hitsCount: 2,
      hits: [
        { total: 15, loc: "Торс", bonusNote: 4 },
        { total: 9, loc: "Голова", deflagrateNote: 6, msPenalty: 3 }
      ]
    });
    expect(html).toContain("(2 попадания)");
    expect(html).toContain("+4 доп.");
    expect(html).toContain("выгор.: взрыв 6");
    expect(html).toContain("−3 мульти-удар");
  });

  it("Экстремальный урон печатает d5 и эффект таблицы", () => {
    const html = card({
      hits: [{ total: 20, loc: "Голова", hasExtreme: true, extremeLevel: 3, critEffect: "Оглушён" }]
    });
    expect(html).toContain("Экстремальный урон");
    expect(html).toContain("d5: 3");
    expect(html).toContain("Оглушён");
  });

  it("бонус Силы подписывается только в рукопашной и помечает Могучее и хват", () => {
    expect(card({ isMelee: true, sbEff: 8, wp: { mightySB: true } }))
      .toContain("S.b +8 (Могучее ×2)");
    expect(card({ isMelee: true, sbEff: 2, sbHalf: true })).toContain("S.b +2 (½ хват)");
    expect(card({ isMelee: false, sbEff: 4 })).not.toContain("S.b");
  });

  // Обратный Хват + Выпад Полной Атакой (стр. 39, wdbc-report): sbHalf сюда
  // приходит уже false (attack.mjs гасит половинку сам), а reverseThrustBonus —
  // отдельная добавка сверху, не замена половинки на целое.
  it("Обратный хват + Выпад Полной Атакой: бонус ½S.b подписан отдельной строкой, без пометки «½ хват»", () => {
    const html = card({ isMelee: true, sbEff: 6, sbHalf: false, reverseThrustBonus: 3 });
    expect(html).toContain("S.b +6");
    expect(html).not.toContain("½ хват");
    expect(html).toContain("+3 (Обратный хват: Выпад Полной Атакой)");
  });

  it("зона «Остаётся» несёт Flush/Spray: игнор укрытия и ручного щита (как кнопка урона)", () => {
    const html = card({ wp: { spray: true, lingerRating: 2, ignoreCover: true, ignoreHandShield: true } });
    const at = html.indexOf('data-linger="2"');
    const zone = html.slice(at, html.indexOf(">", at));
    expect(zone).toContain('data-ignore-cover="1"');
    expect(zone).toContain('data-ignore-hand-shield="1"');
  });

  it("кнопка урона несёт число, место и свойства оружия", () => {
    const html = card({ pen: 6, dtLabel: "Взрывной", damageType: "explosive",
      wp: { fellingRating: 2, primitive: true } });
    expect(html).toContain('data-damage="11"');
    expect(html).toContain('data-penetration="6"');
    expect(html).toContain('data-damage-type="explosive"');
    expect(html).toContain('data-hit-location="Торс"');
    expect(html).toContain('data-felling="2"');
    expect(html).toContain('data-primitive="1"');
    expect(html).toContain("Применить урон 1: <b>11</b> → Торс");
  });

  // Замена кубика на Успехи (стр. 34, wdbc-x1nz.2.49): кнопка появляется,
  // только когда попадание несёт baseDieResult/successes (attack.mjs кладёт
  // их только когда формула урона реально содержала кубик).
  describe("замена кубика на Успехи", () => {
    it("попадание с baseDieResult/successes — кнопка со ссылкой на итог", () => {
      const html = card({ hits: [{ total: 11, loc: "Торс", baseDieResult: 4, successes: 3 }] });
      expect(html).toContain("wh-dmg-swap-btn");
      expect(html).toContain('data-base-die="4"');
      expect(html).toContain('data-successes="3"');
      expect(html).toContain("Кубик→Успехи: 4→3 (итог станет 10)");
    });

    it("итог не уходит в минус, даже если Успехов меньше выпавшего кубика", () => {
      const html = card({ hits: [{ total: 5, loc: "Торс", baseDieResult: 8, successes: 1 }] });
      expect(html).toContain("итог станет 0");
    });

    it("без baseDieResult (нет кубика в формуле урона) — кнопки нет", () => {
      const html = card({ hits: [{ total: 11, loc: "Торс" }] });
      expect(html).not.toContain("wh-dmg-swap-btn");
    });

    it("кнопка и обычная «Применить урон» лежат в одной группе для DOM-обработчика", () => {
      const html = card({ hits: [{ total: 11, loc: "Торс", baseDieResult: 4, successes: 3 }] });
      // Между открытием группы и .wh-apply-dmg-btn может стоять что-то ещё
      // (напр. галочка «Цель вне арки щита», attack-card.mjs::shieldArcCheckbox)
      // — важна не строгая смежность, а то, что обе кнопки внутри ОДНОГО span.
      expect(html).toMatch(/<span class="roll-dmg-hit-group">[\s\S]*?<button class="wh-apply-dmg-btn[\s\S]*wh-dmg-swap-btn[\s\S]*<\/span>/);
    });
  });

  // Вторичные цели Очереди (стр. 35, wdbc-x1nz.2.55) — attack.mjs уже
  // замерил дистанции, здесь проверяется только рендер списка.
  describe("вторичные цели Очереди", () => {
    it("список подсказывает имена и дистанции", () => {
      const html = card({ burstSecondaryTargets: [{ name: "Культист", distanceM: 1.2 }, { name: "Еретик", distanceM: 0 }] });
      expect(html).toContain("Вторичные цели Очереди");
      expect(html).toContain("Культист (1.2м)");
      expect(html).toContain("Еретик (0.0м)");
    });

    it("пустой список — блока нет вовсе", () => {
      const html = card({ burstSecondaryTargets: [] });
      expect(html).not.toContain("Вторичные цели Очереди");
    });
  });

  it("кнопка урона несёт Corrosive/Crippling/Piercing/Haywire (wdbc-plsf)", () => {
    const html = card({
      wp: { corrosiveRating: 3, cripplingRating: 2, piercing: true, haywire: true, haywireRating: 4 }
    });
    expect(html).toContain('data-corrosive="3"');
    expect(html).toContain('data-crippling="2"');
    expect(html).toContain('data-piercing="1"');
    expect(html).toContain('data-haywire="4"');
  });

  it("Haywire(0) — валидный рейтинг («привязан к цели»), не путается с «свойства нет»", () => {
    const html = card({ wp: { haywire: true, haywireRating: 0 } });
    expect(html).toContain('data-haywire="0"');
  });

  it("без этих свойств атрибуты явно нулевые/пустые", () => {
    const html = card();
    expect(html).toContain('data-corrosive="0"');
    expect(html).toContain('data-crippling="0"');
    expect(html).toContain('data-piercing="0"');
    expect(html).toContain('data-haywire=""'); // отсутствие свойства ≠ Haywire(0)
  });

  it("Гибкое оружие запрещает Парирование, но не Уклонение", () => {
    const html = card({ wp: { flexible: true } });
    expect(html).toContain("Парирование (невозможно — Гибкое)");
    expect(html).toContain('class="wh-dodge-btn"');
  });

  it("приём с запретом Уклонения гасит кнопку", () => {
    const html = card({ defense: { dodgeMod: -999, parryMod: -10, note: "Обманный манёвр" } });
    expect(html).toContain("Уклонение (невозможно)");
    expect(html).toContain("Парирование (-10)");
    expect(html).toContain("Обманный манёвр");
  });

  it("кнопка Уклонения несёт data-melee — Отскок (wdbc-9wvm) только от стрелковой", () => {
    expect(card({ isMelee: false })).toContain('data-melee="0"');
    expect(card({ isMelee: true })).toContain('data-melee="1"');
  });

  it("Взрывное/Распыление стрелковой атаки — напоминание про обязательный Отскок при полном накрытии Базы", () => {
    expect(card({ isMelee: false, wp: { blastRating: 3 } })).toContain("Уклонение допустимо только Отскоком");
    expect(card({ isMelee: false, wp: { spray: true } })).toContain("Уклонение допустимо только Отскоком");
  });

  it("напоминания про Отскок нет в рукопашной, без Взрывного/Распыления и когда Уклонение уже недоступно", () => {
    expect(card({ isMelee: true, wp: { blastRating: 3 } })).not.toContain("Уклонение допустимо только Отскоком");
    expect(card({ isMelee: false, wp: {} })).not.toContain("Уклонение допустимо только Отскоком");
    expect(card({ isMelee: false, wp: { blastRating: 3 }, defense: { dodgeMod: -999 } }))
      .not.toContain("Уклонение допустимо только Отскоком");
  });

  // wdbc-p06s: Распыление попадает автоматически по всем в шаблоне —
  // defenseSection (Уклонение/Парирование) относится только к первоначальной
  // цели атакующего броска, кнопка отмены живёт в applyDamageSection рядом
  // с шаблоном/уроном, по разу на каждый отмеченный шаблоном токен.
  // wdbc-8n2c (живая проверка): рейтинг Касания Энтропии считается в attack.mjs,
  // а применяет его damage.mjs, читая data-entropy С КНОПКИ ПРИМЕНЕНИЯ УРОНА
  // (hooks.mjs::ds.entropy). Атрибут стоял только в атрибутах зоны «Остаётся»
  // (и там дважды), из-за чего в живой игре Дар не срабатывал вовсе.
  it("Касание Энтропии: рейтинг едет на кнопке применения урона, а не только в зоне «Остаётся»", () => {
    const html = card({ wp: { entropyRating: 2 } });
    const applyBtn = html.match(/<button class="wh-apply-dmg-btn[^>]*>/)[0];
    expect(applyBtn).toContain('data-entropy="2"');
  });

  it("без Дара на кнопке применения урона стоит нулевой рейтинг Энтропии", () => {
    const applyBtn = card().match(/<button class="wh-apply-dmg-btn[^>]*>/)[0];
    expect(applyBtn).toContain('data-entropy="0"');
  });

  it("Распыление стрелковой атаки — кнопка теста на отмену", () => {
    const html = card({ isMelee: false, wp: { spray: true } });
    expect(html).toContain("wh-spray-cancel-btn");
    expect(html).toContain("Тест на отмену (Распыление, Acrobatics A+0)");
  });

  it("Пироман: кнопка шаблона Распыления помечена data-pyromaniac (поджог укрытий); без Таланта — нет", () => {
    const withTalent = card({ isMelee: false, wp: { spray: true, flame: true }, pyromaniac: true });
    expect(withTalent.match(/<button class="wh-place-template-btn"[^>]*>/)[0]).toContain('data-pyromaniac="1"');
    const without = card({ isMelee: false, wp: { spray: true, flame: true } });
    expect(without.match(/<button class="wh-place-template-btn"[^>]*>/)[0]).not.toContain("data-pyromaniac");
  });

  it("без Распыления, в рукопашной или на промахе — кнопки теста на отмену нет", () => {
    expect(card({ isMelee: false, wp: {} })).not.toContain("wh-spray-cancel-btn");
    expect(card({ isMelee: true, wp: { spray: true } })).not.toContain("wh-spray-cancel-btn");
    expect(card({ isMelee: false, wp: { spray: true }, hit: false, hits: [], hitsCount: 0 }))
      .not.toContain("wh-spray-cancel-btn");
  });

  it("Взрывное (без Распыления) не получает кнопку теста на отмену — только текстовое напоминание", () => {
    const html = card({ isMelee: false, wp: { blastRating: 3 } });
    expect(html).not.toContain("wh-spray-cancel-btn");
    expect(html).toContain("Уклонение допустимо только Отскоком");
  });

  it("по технике предлагается Вираж", () => {
    expect(card({ defense: { targetIsVehicle: true } })).toContain("Вираж");
    expect(card()).not.toContain("Вираж");
  });

  // Сжатие (мутация Compression, wdbc-1rno) — кнопка рядом с Уклонением/
  // Парированием, только если попадание НЕ в Торс. Доступность самой
  // мутации у защищающегося актора проверяется позже, в defense.mjs —
  // здесь только видимость кнопки по месту попадания (см. шапку файла:
  // модуль ничего не знает про Foundry-документы/акторов).
  it("Сжатие: место попадания — конечность/голова — кнопка есть, несёт локацию", () => {
    const html = card({ hitLocLabel: "Голова" });
    expect(html).toContain("wh-compress-btn");
    expect(html).toContain('data-location="Голова"');
    expect(html).toContain("Сжатие (Голова)");
  });

  it("Сжатие: попадание в Торс — кнопки нет", () => {
    expect(card({ hitLocLabel: "Торс" })).not.toContain("wh-compress-btn");
  });

  // wdbc-8dyp: Избирательная атака в руку/ногу (стр. 35) называет часть тела
  // БЕЗ стороны — AIM_LOCATIONS (combat/attack-outcome.mjs) даёт «Рука»/
  // «Нога»/«Сочленение / Шея»/«Глаз (Голова)». Раньше кнопка не появлялась
  // вовсе: COMPRESSIBLE_LOCATIONS сравнивался с «Рука» напрямую и не совпадал.
  // Текст самой мутации не отличает прицельное попадание от случайного
  // («Когда он получает попадание в конечность или голову...») — кнопка
  // должна быть, и нести УЖЕ нормализованную (сторонюю) метку, ту же
  // конвенцию, что LOCATION_TO_ARMOR в combat/damage.mjs («Рука» → правая).
  it("Сжатие: Избирательная атака в руку — кнопка есть, несёт «П. Рука»", () => {
    const html = card({ hitLocLabel: "Рука" });
    expect(html).toContain("wh-compress-btn");
    expect(html).toContain('data-location="П. Рука"');
    expect(html).toContain("Сжатие (П. Рука)");
  });

  it("Сжатие: Избирательная атака в ногу — кнопка есть, несёт «П. Нога»", () => {
    const html = card({ hitLocLabel: "Нога" });
    expect(html).toContain("wh-compress-btn");
    expect(html).toContain('data-location="П. Нога"');
    expect(html).toContain("Сжатие (П. Нога)");
  });

  it("Сжатие: Избирательная атака в Сочленение/Шею или Глаз — нормализуется в Голову", () => {
    expect(card({ hitLocLabel: "Сочленение / Шея" })).toContain('data-location="Голова"');
    expect(card({ hitLocLabel: "Глаз (Голова)" })).toContain('data-location="Голова"');
  });

  it("Сжатие: случайное попадание уже со стороной — метка не меняется, заметки о дефолте нет", () => {
    const html = card({ hitLocLabel: "Л. Нога" });
    expect(html).toContain('data-location="Л. Нога"');
    expect(html).toContain("Сжатие (Л. Нога)");
    expect(html).not.toContain("не называет сторону");
  });

  it("Сжатие: цель — техника — кнопки нет, даже если бы локация совпала", () => {
    const html = card({ hitLocLabel: "Голова", defense: { targetIsVehicle: true } });
    expect(html).not.toContain("wh-compress-btn");
  });

  it("сдвиг места попадания даёт кнопки ±A.b и гасит текущую", () => {
    const html = card({ locShift: { max: 2, current: -1 } });
    expect(html).toContain("Сдвинуть место попадания (±2, A.b) — только Стрелок");
    expect(html).toContain('data-shift="-2"');
    expect(html).toContain('data-shift="-1" disabled');
    expect(html).toContain('data-shift="2"');
  });

  // Верхом попадание делится между двумя телами, а на сцене у пары обычно один
  // токен: без строки в карточке урон, назначенный всаднику, ушёл бы скакуну
  // просто потому, что кликнули по видимому токену (стр. 478).
  it("печатает, кого выцелили в паре «всадник + скакун»", () => {
    const html = card({ notes: { mount: "Верхом: попадание во ВСАДНИКА — Кетар" } });
    expect(html).toContain("Верхом: попадание во ВСАДНИКА — Кетар");
    expect(card()).not.toContain("Верхом:");
  });

  it("блок боеприпасов печатается только для стрелкового", () => {
    const html = card({ ammo: { name: "Кракен", mods: "Пробитие +3", magCur: 23, magMax: 24, spent: 1 } });
    expect(html).toContain("Кракен");
    expect(html).toContain("<b>23/24</b>");
    expect(html).toContain("(израсходовано: 1)");
    expect(card({ isMelee: true })).not.toContain("Магазин");
  });

  it("Подавление печатает число попаданий и штраф теста", () => {
    expect(card({ suppression: { pen: "−20", hits: 2, cap: 4 } }))
      .toContain("ГМ распределяет <b>2</b> попадания в торс");
  });

  // sourceActor (wdbc-1rno, 12.09.2026): кнопка теста Подавления несёт UUID
  // стрелка — иначе связь стрелка с тестом терялась бы к моменту клика по
  // кнопке в чате (см. заголовок module/rules/hatred.mjs).
  it("кнопка Подавления несёт UUID стрелка для cross-actor правил", () => {
    const html = card({ attackerUuid: "Actor.shooter-1", suppression: { testMod: -20, hits: 2, cap: 4 } });
    expect(html).toContain('wh-suppression-test-btn" type="button" data-test-mod="-20" data-attacker-uuid="Actor.shooter-1"');
  });

  it("кнопка Огня из Всех Орудий несёт UUID стрелка", () => {
    const html = card({ attackerUuid: "Actor.shooter-1", allGunsBlazing: { testMod: -10 } });
    expect(html).toContain('wh-all-guns-blazing-btn" type="button" data-test-mod="-10" data-attacker-uuid="Actor.shooter-1"');
  });

  // «Заведомо безопасно» (стр. 33, wdbc-x1nz.2.62): галочка ГМа рядом с обеими
  // кнопками теста Подавления — auto-pass без броска (hooks.mjs читает её).
  it("Подавление: галочка «Заведомо безопасно» рядом с кнопкой теста", () => {
    const html = card({ suppression: { testMod: -20, hits: 2, cap: 4 } });
    expect(html).toContain("wh-suppression-safe-cb");
    expect(html).toContain("Заведомо безопасно");
  });

  it("Огонь из Всех Орудий: та же галочка рядом с его кнопкой теста", () => {
    const html = card({ allGunsBlazing: { testMod: -10 } });
    expect(html).toContain("wh-suppression-safe-cb");
  });

  it("Порча печатает только доступные при текущей Cor эффекты", () => {
    const html = card({ corVal: 30, corEffects: [
      { cor: 10, text: "Пьёт кровь" }, { cor: 60, text: "Говорит" }
    ] });
    expect(html).toContain("Порча 10+: Пьёт кровь");
    expect(html).not.toContain("Говорит");
  });

  it("готовые блоки вставляются как есть", () => {
    const html = card({ blocks: {
      props: "<div>СВОЙСТВА</div>", quality: "<div>КАЧЕСТВО</div>",
      splinter: "<div>ОСКОЛОК</div>", targetEffects: "<div>ЭФФЕКТЫ</div>",
      dice: "<div>КУБЫ</div>"
    } });
    for (const block of ["СВОЙСТВА", "КАЧЕСТВО", "ОСКОЛОК", "ЭФФЕКТЫ", "КУБЫ"]) {
      expect(html).toContain(block);
    }
    expect(html).toContain("Показать кубы");          // обёртка «коробочек» — на карточке
    expect(card()).not.toContain("Показать кубы");    // кубов нет — нет и пустой обёртки
  });

  it("Выжигание Души предлагается только с id атакующего", () => {
    expect(card({ soulBurnActorId: "actor-1" })).toContain('data-attacker-id="actor-1"');
    expect(card()).not.toContain("wh-soulburn-btn");
  });

  // ── Взрывное ────────────────────────────────────────────────────────────
  it("Взрывное: одно попадание подписывается «Взрыв», а не «Попадание»", () => {
    const html = card({ wp: { blastRating: 3 } });
    expect(html).toContain("Взрыв 1");
    expect(html).not.toContain("Попадание 1<");
  });

  it("Взрывное: несколько шаблонов очереди — отдельная заметка про Уклонение", () => {
    const html = card({
      wp: { blastRating: 3 }, hitsCount: 2,
      hits: [{ total: 10, loc: "Торс" }, { total: 8, loc: "Торс" }]
    });
    expect(html).toContain("Взрыв 1");
    expect(html).toContain("Взрыв 2");
    expect(html).toContain("отдельный шаблон, размещается до Уклонения");
  });

  it("Взрывное: одно попадание не печатает заметку про несколько шаблонов", () => {
    expect(card({ wp: { blastRating: 3 } })).not.toContain("отдельный шаблон");
  });

  // Стр. 36, wdbc-x1nz.2.63: «каждое попадание, вызывающее взрыв, считается
  // отдельным шаблоном» — раньше на всю карточку была одна общая кнопка
  // «Разместить шаблон», даже когда очередь давала несколько попаданий.
  describe("Взрывное: отдельный шаблон на каждое попадание Очереди (wdbc-x1nz.2.63)", () => {
    it("одно попадание — одна общая кнопка (как раньше), без нумерации", () => {
      const html = card({ wp: { blastRating: 3 } });
      expect(html).toContain("Разместить шаблон и отметить цели");
      expect(html).not.toContain("Разместить шаблон 1");
    });

    it("несколько попаданий — своя кнопка на каждое, без общей", () => {
      const html = card({
        wp: { blastRating: 3 }, hitsCount: 2,
        hits: [{ total: 10, loc: "Торс" }, { total: 8, loc: "Торс" }]
      });
      expect(html).toContain("Разместить шаблон 1 и отметить цели");
      expect(html).toContain("Разместить шаблон 2 и отметить цели");
      expect(html).not.toContain("Разместить шаблон и отметить цели");
    });

    it("Остаётся (Linger) — по-прежнему одна общая зона, даже при нескольких попаданиях", () => {
      const html = card({
        wp: { blastRating: 3, lingerRating: 2 }, hitsCount: 2,
        hits: [{ total: 10, loc: "Торс" }, { total: 8, loc: "Торс" }]
      });
      expect(html).toContain("Разместить зону «Остаётся»");
      expect(html).not.toContain("Разместить шаблон 1");
    });

    it("Распыление (Spray) — одна общая кнопка независимо от числа попаданий", () => {
      const html = card({
        wp: { spray: true }, hitsCount: 2,
        hits: [{ total: 10, loc: "Торс" }, { total: 8, loc: "Торс" }]
      });
      expect(html).toContain("Разместить шаблон и отметить цели");
      expect(html).not.toContain("Разместить шаблон 1");
    });
  });

  it("Взрывное: кнопка урона подсказывает отметить всех в радиусе", () => {
    expect(card({ wp: { blastRating: 5 } })).toContain("отметьте всех в радиусе 5м");
    expect(card()).not.toContain("отметьте всех в радиусе");
  });

  it("Взрывное «под цель»: промах печатает смещение по розе", () => {
    const html = card({
      hit: false, deg: 2, hits: [], hitsCount: 0,
      notes: { blastScatter: { distance: 6, radius: 3, dir: { n: 3, label: "Вправо", icon: "➡️" } } }
    });
    expect(html).toContain("Взрыв мимо цели");
    expect(html).toContain("<b>6м</b>");
    expect(html).toContain("Вправо");
    expect(html).toContain('направление <span class="wh-scatter-dir-n">3</span>/8');
    expect(html).toContain("Радиус взрыва <b>3м</b>");
  });

  it("промах со смещением: шаблон и «Применить урон» в точке смещения (Флак, Сергей 08.12)", () => {
    const html = card({
      hit: false, deg: 2, hitsCount: 0, hits: [{ total: 9, loc: "Торс" }], wp: { blastRating: 3 },
      notes: { blastScatter: { distance: 6, radius: 3, dir: { n: 3, label: "Вправо", icon: "➡️" } } }
    });
    expect(html).toContain("wh-place-template-btn");
    expect(html).toMatch(/<button class="wh-apply-dmg-btn[^>]*data-damage="9"/);
    expect(html).not.toContain("wh-place-template-btn\" type=\"button\" data-shape=\"circle\" data-meters=\"0\"");
  });

  it("без смещения заметка о промахе взрыва не печатается", () => {
    expect(card({ hit: false, deg: 2, hits: [], hitsCount: 0 })).not.toContain("Взрыв мимо цели");
  });
});

describe("карточка заклинившего оружия", () => {
  it("печатает бросок и требование устранить Клин", () => {
    const html = jamCard({ weaponName: "Лазган", rv: 96, blocks: { props: "<div>СВОЙСТВА</div>" } });
    expect(html).toContain("Лазган");
    expect(html).toContain("<b>96</b>");
    expect(html).toContain("Оружие заклинило!");
    expect(html).toContain("СВОЙСТВА");
  });
});

// ════════════════════════════════════════════════════════════════════════════
//  Распыление даёт цели ОДНУ защиту (wdbc-09t)
//
//  Книга (стр. 168): поток попадает автоматически, а «цель может пройти тест
//  A+0, чтобы избежать попадания» — Реакция при этом не тратится. Уклонения и
//  Парирования против потока книга не даёт вовсе. Пока попадание Spray могло
//  быть промахом, секции защиты просто не было; с авто-попаданием hit стал
//  всегда true, и цель начала видеть обе кнопки сразу.
// ════════════════════════════════════════════════════════════════════════════

describe("защита от Распыления", () => {
  it("у Spray только тест на отмену — Уклонения и Парирования нет", () => {
    const html = card({ isMelee: false, wp: { spray: true }, autoHit: "spray" });
    expect(html).toContain("wh-spray-cancel-btn");
    expect(html, "лишняя кнопка сожжёт Реакцию впустую").not.toContain("wh-dodge-btn");
    expect(html).not.toContain("wh-parry-btn");
  });

  it("у обычного стрелкового оружия защита на месте", () => {
    const html = card({ isMelee: false, wp: {} });
    expect(html).toContain("wh-dodge-btn");
    expect(html).toContain("wh-parry-btn");
  });
});

// Захват (стр. 12, wdbc-x1nz.2.66.13): «−30 Парирования (или +3 Успеха от
// предыдущего Парирования)» — альтернативная кнопка Парирования появляется
// только когда attack.mjs уже посчитал pool.canWaiveGrappleParry (банк ≥3
// Успехов от предыдущей атаки того же противника, сама эта атака — Захват).
describe("Захват: альтернативная кнопка Парирования без штрафа за 3 банковских Успеха", () => {
  it("pool.canWaiveGrappleParry — кнопка появляется рядом с обычным Парированием", () => {
    const html = card({ isMelee: true, wp: {},
      pool: { successes: 5, hits: 0, cost: 0, perHit: 0, canRecoil: false, canWaiveGrappleParry: true } });
    expect(html).toContain("wh-pool-grapple-parry-btn");
    expect(html).toContain("wh-parry-btn"); // обычная кнопка остаётся, это альтернатива, не замена
    // wdbc-t3c3t.6: не отдельный бросок, а снятие из пула по цене Парирования
    // (обработчик .wh-pool-spend-btn, costPenalty = parryMod).
    expect(html).toMatch(/class="wh-pool-spend-btn wh-pool-grapple-parry-btn"[^>]*data-cost-by-parry="1"/);
  });

  it("pool без canWaiveGrappleParry (не Захват / банка недостаточно) — кнопки нет", () => {
    const html = card({ isMelee: true, wp: {},
      pool: { successes: 1, hits: 0, cost: 0, perHit: 0, canRecoil: false, canWaiveGrappleParry: false } });
    expect(html).not.toContain("wh-pool-grapple-parry-btn");
  });

  it("нет пула вовсе (pool: null) — кнопки нет, не падает", () => {
    const html = card({ isMelee: true, wp: {}, pool: null });
    expect(html).not.toContain("wh-pool-grapple-parry-btn");
  });
});

// Незримое (стр. 32, wdbc-1rno.2) — Уклонение/Парирование гейтятся, пока
// цель не засекла атаку; реактивные кнопки засечения рядом с ними.
describe("Незримое: гейт Уклонения/Парирования и кнопки засечения", () => {
  it("unseen=false (по умолчанию) — Уклонение/Парирование обычные, кнопок засечения нет", () => {
    const html = card();
    expect(html).not.toContain("wh-unseen-detect-btn");
    expect(html).not.toContain("wh-unseen-locked");
    expect(html).toContain('<button class="wh-dodge-btn" type="button"');
  });

  it("unseen=true, unseenDetected=false — Уклонение/Парирование disabled+locked, обе кнопки засечения на месте", () => {
    const html = card({ unseen: true });
    expect(html).toContain("wh-unseen-detect-btn");
    expect(html).toContain('data-skill="psyniscience"');
    expect(html).toContain('data-skill="techUse"');
    expect(html).toContain('class="wh-dodge-btn wh-unseen-locked" type="button" disabled');
    expect(html).toContain('class="wh-parry-btn wh-unseen-locked" type="button" disabled');
  });

  it("unseen=true, unseenDetected=true — Уклонение/Парирование как обычно, кнопок засечения нет", () => {
    const html = card({ unseen: true, unseenDetected: true });
    expect(html).not.toContain("wh-unseen-detect-btn");
    expect(html).not.toContain("wh-unseen-locked");
    expect(html).toContain('<button class="wh-dodge-btn" type="button"');
  });

  it("unseenPenalty (Сокрытая Угроза −50) — печатается в подписи кнопок засечения", () => {
    const html = card({ unseen: true, unseenPenalty: -50 });
    expect(html).toContain("Пси-чутьё -50");
    expect(html).toContain("Ноосканирование -50");
  });

  it("промах — как и остальная защита, блока Незримого нет вовсе (весь блок защиты не рендерится)", () => {
    const html = card({ unseen: true, hit: false, deg: 2, hits: [], hitsCount: 0 });
    expect(html).not.toContain("wh-unseen-detect-btn");
  });

  it("dodgeMod<=-900 (напр. Атака всем телом) сильнее unseen для Уклонения — кнопка навсегда disabled, без данных на разблок; Парирование при этом всё ещё unseen-locked (свой независимый гейт)", () => {
    const html = card({ unseen: true, defense: { dodgeMod: -900 } });
    expect(html).toContain('class="wh-dodge-btn wh-dodge-disabled" disabled');
    expect(html).toContain('class="wh-parry-btn wh-unseen-locked" type="button" disabled');
  });

  it("sixthSenseBypassAvailable — кнопка «Шестое Чувство» на месте рядом с засечением", () => {
    const html = card({ unseen: true, sixthSenseBypassAvailable: true });
    expect(html).toContain('data-bypass="sixthSense"');
    expect(html).toContain('data-persistent="1"');
    expect(html).not.toContain('data-bypass="musicOfBattle"');
  });

  it("musicOfBattleBypassAvailable — кнопка «Музыка Битвы», persistent=0", () => {
    const html = card({ unseen: true, musicOfBattleBypassAvailable: true });
    expect(html).toContain('data-bypass="musicOfBattle"');
    expect(html).toContain('data-persistent="0"');
  });

  it("unseenDetected=true — кнопки обхода не рендерятся, даже если бы были доступны (не unseenLocked)", () => {
    const html = card({ unseen: true, unseenDetected: true, sixthSenseBypassAvailable: true, musicOfBattleBypassAvailable: true });
    expect(html).not.toContain("wh-unseen-bypass-btn");
  });
});

describe("Спиной к Спине/Back to Back: показ носителей Fanatic в контакте с целью", () => {
  it("пусто без кандидатов", () => {
    const html = card({ fanaticIntercepts: [] });
    expect(html).not.toContain("wh-back-to-back-mark-used");
    expect(html).not.toContain("носитель Fanatic");
  });

  it("свободный перехват — имя кандидата и кнопка «Отметить»", () => {
    const html = card({ fanaticIntercepts: [{ uuid: "Actor.f1", name: "Телохранитель", freeUse: true }] });
    expect(html).toContain("носитель Fanatic");
    expect(html).toContain("Телохранитель");
    expect(html).toContain('class="wh-back-to-back-mark-used"');
    expect(html).toContain('data-fanatic-uuid="Actor.f1"');
    expect(html).not.toContain("уже отмечен использованным");
  });

  it("бесплатный перехват уже потрачен этим Раундом — без кнопки «Отметить»", () => {
    const html = card({ fanaticIntercepts: [{ uuid: "Actor.f1", name: "Телохранитель", freeUse: false }] });
    expect(html).toContain("уже отмечен использованным");
    expect(html).not.toContain("wh-back-to-back-mark-used");
  });

  it("несколько кандидатов — каждый своей строкой", () => {
    const html = card({ fanaticIntercepts: [
      { uuid: "Actor.f1", name: "Первый", freeUse: true },
      { uuid: "Actor.f2", name: "Второй", freeUse: false }
    ] });
    expect(html).toContain("Первый");
    expect(html).toContain("Второй");
    expect(html).toContain('class="wh-back-to-back-mark-used" data-fanatic-uuid="Actor.f1"');
    expect(html).not.toContain('class="wh-back-to-back-mark-used" data-fanatic-uuid="Actor.f2"');
  });

  it("одноимённые носители в строке различаются именем токена (Sahara fanatic-back-to-back п.2)", () => {
    const html = card({ fanaticIntercepts: [
      { uuid: "Actor.f1", name: "Культист", tokenName: "Культист Альфа", freeUse: true },
      { uuid: "Actor.f2", name: "Культист", tokenName: "Культист Бета", freeUse: true }
    ] });
    expect(html).toContain("носитель Fanatic — <b>Культист (Культист Альфа)</b>");
    expect(html).toContain("носитель Fanatic — <b>Культист (Культист Бета)</b>");
  });
});

describe("Спиной к Спине: кнопка переноса урона на Фанатика в группе каждого попадания", () => {
  const f1 = { uuid: "Actor.f1", name: "Телохранитель", freeUse: true, tokenUuid: "Scene.s.Token.f1" };
  const groups = html => html.split('class="roll-dmg-hit-group"').slice(1);

  it("без кандидатов кнопки нет", () => {
    expect(card({ fanaticIntercepts: [] })).not.toContain("wh-fanatic-redirect-btn");
  });

  it("у попадания — кнопка с data-force-target токена Фанатика и его uuid", () => {
    const html = card({ fanaticIntercepts: [f1] });
    const [group] = groups(html);
    expect(group).toContain('class="wh-fanatic-redirect-btn"');
    expect(group).toContain('data-force-target="Scene.s.Token.f1"');
    expect(group).toContain('data-fanatic-uuid="Actor.f1"');
    expect(group).toContain('data-mirror-hit="1"');
  });

  it("без токена — force-target падает на uuid актора", () => {
    const html = card({ fanaticIntercepts: [{ uuid: "Actor.f2", name: "Второй", freeUse: false }] });
    expect(html).toContain('data-force-target="Actor.f2"');
  });

  it("кнопка не носит собственного урона и не имеет класса «Применить урон» — число берётся с главной кнопки группы", () => {
    const html = card({ fanaticIntercepts: [f1] });
    const tag = html.match(/<button[^>]*class="wh-fanatic-redirect-btn"[^>]*>/)[0];
    expect(tag).not.toContain("data-damage");
    expect(html.match(/class="wh-apply-dmg-btn/g)).toHaveLength(1);
  });

  it("каждое попадание очереди получает свою кнопку на каждого кандидата", () => {
    const html = card({
      hitsCount: 2, hits: [{ total: 11, loc: "Торс" }, { total: 7, loc: "Голова" }],
      fanaticIntercepts: [f1, { uuid: "Actor.f2", name: "Второй", freeUse: true }]
    });
    const gs = groups(html);
    expect(gs).toHaveLength(2);
    for (const g of gs) {
      expect(g.match(/class="wh-fanatic-redirect-btn"/g)).toHaveLength(2);
    }
  });

  it("попадание, уведённое в Орду, кнопки Фанатика не получает", () => {
    const html = card({ hordeHits: [true], fanaticIntercepts: [f1] });
    expect(html).not.toContain("wh-fanatic-redirect-btn");
  });

  it("бесплатный перехват свободен — у любого носителя есть «Отметить», без подписи про Реакцию", () => {
    const html = card({ fanaticIntercepts: [{ uuid: "Actor.n1", name: "Природный", freeUse: true }] });
    expect(html).toContain("wh-back-to-back-mark-used");
    expect(html).not.toContain("уже отмечен использованным");
  });

  it("бесплатный перехват потрачен — «Отметить» нет, подпись про обычный перехват за Реакцию", () => {
    const html = card({ fanaticIntercepts: [{ uuid: "Actor.n1", name: "Природный", freeUse: false }] });
    expect(html).not.toContain("wh-back-to-back-mark-used");
    expect(html).toContain("уже отмечен использованным");
    expect(html).toContain("за Реакцию");
  });
});

describe("Спаситель Туманов (Мастер Казней, Sahara 1-54b9): обмен местами после перехвата Fanatic", () => {
  it("кнопка «Поменяться местами с целью» — только у носителя Таланта, с токеном цели в данных", () => {
    const html = card({ fanaticIntercepts: [
      { uuid: "Actor.f1", name: "Телохранитель", freeUse: true, savior: true, targetTokenUuid: "Scene.s.Token.t9" },
      { uuid: "Actor.f2", name: "Простой", freeUse: true, savior: false, targetTokenUuid: "Scene.s.Token.t9" }
    ] });
    expect(html).toContain('class="wh-mist-savior-swap"');
    expect(html).toContain('data-fanatic-uuid="Actor.f1" data-target-token-uuid="Scene.s.Token.t9"');
    expect(html.match(/wh-mist-savior-swap/g)).toHaveLength(1);
  });

  it("без токена цели кнопки нет", () => {
    const html = card({ fanaticIntercepts: [{ uuid: "Actor.f1", name: "Телохранитель", freeUse: true, savior: true, targetTokenUuid: "" }] });
    expect(html).not.toContain("wh-mist-savior-swap");
  });
});

describe("«Перехват»: одноимённые носители Fanatic различимы в подписи кнопки", () => {
  const labels = html => [...html.matchAll(/<button[^>]*class="wh-fanatic-redirect-btn"[\s\S]*?<\/button>/g)]
    .map(m => m[0].replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim());

  it("разные имена — подпись как раньше", () => {
    const html = card({ fanaticIntercepts: [
      { uuid: "Actor.f1", name: "Первый", freeUse: true, tokenUuid: "Scene.s.Token.a", tokenName: "Первый" },
      { uuid: "Actor.f2", name: "Второй", freeUse: true, tokenUuid: "Scene.s.Token.b", tokenName: "Второй" }
    ] });
    expect(labels(html)).toEqual(["Перехват: Первый", "Перехват: Второй"]);
  });

  it("одно имя актора, разные имена токенов — добавляется имя токена", () => {
    const html = card({ fanaticIntercepts: [
      { uuid: "Actor.f1", name: "Культист", freeUse: true, tokenUuid: "Scene.s.Token.a", tokenName: "Культист у двери" },
      { uuid: "Actor.f2", name: "Культист", freeUse: true, tokenUuid: "Scene.s.Token.b", tokenName: "Культист на лестнице" }
    ] });
    expect(labels(html)).toEqual(["Перехват: Культист (Культист у двери)", "Перехват: Культист (Культист на лестнице)"]);
  });

  it("одно имя и у токенов — нумерация по порядку", () => {
    const html = card({ fanaticIntercepts: [
      { uuid: "Actor.f1", name: "Культист", freeUse: true, tokenUuid: "Scene.s.Token.a", tokenName: "Культист" },
      { uuid: "Actor.f2", name: "Культист", freeUse: true, tokenUuid: "Scene.s.Token.b", tokenName: "Культист" }
    ] });
    expect(labels(html)).toEqual(["Перехват: Культист #1", "Перехват: Культист #2"]);
  });

  it("имя токена тоже совпало у двух — для них #n, третий одноимённый остаётся с именем токена", () => {
    const html = card({ fanaticIntercepts: [
      { uuid: "Actor.f1", name: "Культист", freeUse: true, tokenName: "Страж" },
      { uuid: "Actor.f2", name: "Культист", freeUse: true, tokenName: "Страж" },
      { uuid: "Actor.f3", name: "Культист", freeUse: true, tokenName: "Дозорный" }
    ] });
    expect(labels(html)).toEqual(["Перехват: Культист #1", "Перехват: Культист #2", "Перехват: Культист (Дозорный)"]);
  });

  it("без имени токена (старые данные) — #n; один кандидат не меняется", () => {
    expect(labels(card({ fanaticIntercepts: [
      { uuid: "Actor.f1", name: "Культист", freeUse: true },
      { uuid: "Actor.f2", name: "Культист", freeUse: true }
    ] }))).toEqual(["Перехват: Культист #1", "Перехват: Культист #2"]);
    expect(labels(card({ fanaticIntercepts: [{ uuid: "Actor.f1", name: "Один", freeUse: true, tokenName: "Другой" }] })))
      .toEqual(["Перехват: Один"]);
  });

  it("номер попадания остаётся впереди, data-атрибуты не меняются", () => {
    const html = card({ hitsCount: 2, hits: [{ total: 11, loc: "Торс" }, { total: 7, loc: "Голова" }],
      fanaticIntercepts: [
        { uuid: "Actor.f1", name: "Культист", freeUse: true, tokenUuid: "Scene.s.Token.a", tokenName: "Культист" },
        { uuid: "Actor.f2", name: "Культист", freeUse: true, tokenUuid: "Scene.s.Token.b", tokenName: "Культист" }
      ] });
    expect(labels(html)).toEqual(["Перехват 1: Культист #1", "Перехват 1: Культист #2", "Перехват 2: Культист #1", "Перехват 2: Культист #2"]);
    expect(html).toContain('data-fanatic-uuid="Actor.f2" data-force-target="Scene.s.Token.b"');
  });
});

// Возврат QA 29.11: у ЭМИ-гранаты (Dmg «—», Haywire (3)) не было кнопки, через которую ЭМИ доходит до цели.
describe("ЭМИ без урона", () => {
  it("попадание без урона с ЭМИ — кнопка «ЭМИ по отмеченным целям» и поле радиусом X", () => {
    const html = card({ hits: [], wp: { ...base.wp, haywire: true, haywireRating: 3 } });
    expect(html).toContain("wh-apply-haywire-btn");
    expect(html).toContain('data-rating="3"');
    expect(html).toContain('data-meters="3"');
  });
  it("промах — кнопки нет; оружие с уроном — ЭМИ идёт через «Применить урон»", () => {
    expect(card({ hit: false, hits: [], hitsCount: 0, wp: { ...base.wp, haywire: true, haywireRating: 3 } })).not.toContain("wh-apply-haywire-btn");
    expect(card({ wp: { ...base.wp, haywire: true, haywireRating: 3 } })).not.toContain("wh-apply-haywire-btn");
  });
});

// Возврат QA 05.12: у гранат без урона (core стр. 187: Dmg «Нет» / «†» — Вихревая, Оглушающая, Фотонная,
// Галлюциногенная, Паутинная, Дымовая) кнопка шаблона жила только внутри блока «Применить урон»,
// которого без урона нет, — зону нельзя было поставить вовсе.
describe("зона у оружия без урона", () => {
  const noDmg = wp => card({ hits: [], dtLabel: "", pen: 0, wp });
  it("Вихревая: портал «Остаётся» без срока, со смещением 1d10 и режимом vortex", () => {
    const html = noDmg({ blastRating: 6, lingerRating: "?", lingerDrift: "1d10", lingerMode: "vortex" });
    expect(html).toContain("wh-place-template-btn");
    expect(html).toContain('data-meters="6"');
    expect(html).toContain('data-linger="?"');
    expect(html).toContain('data-linger-drift="1d10"');
    expect(html).toContain('data-linger-mode="vortex"');
    expect(html).toContain("Разместить зону «Остаётся»");
    expect(html).not.toContain("Применить к цели");
  });
  it("Оглушающая (Blast 3, без урона): разовый шаблон — отметить цели", () => {
    const html = noDmg({ blastRating: 3 });
    expect(html).toContain("wh-place-template-btn");
    expect(html).toContain('data-meters="3"');
    expect(html).not.toContain("data-linger");
  });
  it("Паутинная (Linger 10 без урона): разовый шаблон, а не зона с уроном 0 каждый ход", () => {
    const html = noDmg({ blastRating: 3, lingerRating: 10 });
    expect(html).toContain("wh-place-template-btn");
    expect(html).not.toContain("data-linger");
  });
  it("Дымовая (Smoke 7): кнопка дымовой завесы", () => {
    const html = noDmg({ smokeRating: 7 });
    expect(html).toContain("wh-place-smoke-btn");
    expect(html).toContain('data-meters="7"');
  });
  it("промах — ни шаблона, ни дыма; ЭМИ без урона остаётся в своей секции", () => {
    expect(card({ hit: false, hits: [], hitsCount: 0, wp: { blastRating: 6, lingerRating: "?", lingerMode: "vortex" } }))
      .not.toContain("wh-place-template-btn");
    expect(card({ hit: false, hits: [], hitsCount: 0, wp: { smokeRating: 7 } })).not.toContain("wh-place-smoke-btn");
    const emp = noDmg({ haywire: true, haywireRating: 3, blastRating: 3 });
    expect(emp.match(/wh-place-template-btn/g)).toHaveLength(1);
  });
  it("оружие с уроном — шаблон по-прежнему один, в блоке «Применить урон»", () => {
    const html = card({ wp: { blastRating: 3 } });
    expect(html.match(/wh-place-template-btn/g)).toHaveLength(1);
  });
});

// Всадник-Защитник (за столом 05.12): «из засады» — галочка «Цель Врасплох»,
// «со спины» — Незримая атака. Обе гасят перевод попадания на всадника
// (rules/mount.mjs::hitTarget читает data-unseen кнопки, которую жмёт игрок).
describe("кнопка верхового попадания: засада для Всадника-Защитника", () => {
  const btn = html => html.match(/<button class="wh-mount-hit-btn"[^>]*>/)?.[0] ?? "";
  it("обычная атака — data-unseen=0, засада или Незримая — 1", () => {
    expect(btn(card())).toContain('data-unseen="0"');
    expect(btn(card({ ambush: true }))).toContain('data-unseen="1"');
    expect(btn(card({ unseen: true }))).toContain('data-unseen="1"');
  });
  // QA 07.12 (task-c40e): у подрыва Жилета кнопка была — взрыв и поток накрывают обоих, делить нечего.
  it("взрыв и поток — без кнопки", () => {
    expect(card({ wp: { blastRating: 6 } })).not.toContain("wh-mount-hit-btn");
    expect(card({ wp: { spray: true } })).not.toContain("wh-mount-hit-btn");
  });
});

// task-40f9 (справка Аудита spravka-gaz-0612): Газовая Бомба — Blast 6, Toxic 1, Linger 1d10, урона нет. Облако
// газа держится зоной и травит вошедших (кнопки Toxic без проверки пробития) — режим зоны gas.
describe("облако газа без урона", () => {
  const noDmg = wp => card({ hits: [], dtLabel: "", pen: 0, wp });
  it("Toxic + Linger: зона «Остаётся» режима gas со свойствами газа", () => {
    const html = noDmg({ blastRating: 6, lingerRating: "1d10", breachProps: [{ key: "toxic", rating: 1 }] });
    expect(html).toContain('data-linger="1d10"');
    expect(html).toContain('data-linger-mode="gas"');
    expect(html).toContain('data-gas-props="[{&quot;key&quot;:&quot;toxic&quot;,&quot;rating&quot;:1}]"');
    expect(html).toContain("облако газа");
  });
  it("Linger без свойств «при пробитии» (Паутинная) — по-прежнему разовый шаблон", () => {
    expect(noDmg({ blastRating: 3, lingerRating: 10, breachProps: [] })).not.toContain("data-linger");
  });
});
