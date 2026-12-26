# Карта систем

Зачем этот файл: агент часто не знает, что какая-то механика вообще
реализована, пока не наткнётся на неё случайно или пока владелец не скажет
прямо. Здесь — где искать код/данные КАЖДОЙ игровой системы, сгруппированные
по смыслу книги, а не по алфавиту файлов. Читается в начале сессии вместе с
[AGENTS.md](../AGENTS.md) (который остаётся источником истины по конвенциям
и ловушкам — этот файл только карта местности).

## Как искать, если системы нет в списке ниже

Одна механика почти всегда — 2-3 файла с одинаковым смысловым именем:

- `module/rules/<имя>.mjs` — чистая логика/арифметика, без Foundry, тестируется
  напрямую;
- `module/combat/<имя>.mjs` или `module/apps/<имя>.mjs` — обвязка Foundry
  (диалог, кнопка, hook, чат-карточка);
- `module/constants/<имя>.mjs` — таблицы/данные, если механика табличная.

Имя файла обычно — английская калька названия Таланта/Мутации/Дара из книги
(Blood Shield → `blood-shield.mjs`, Кровавый Щит). Если не находится по
русскому названию — искать по `grep` английское имя предмета в `packs-src/`,
оттуда брать `flags`/`name` для поиска по коду.

## Поддержание каталога

Не полная пересборка на каждую сессию — только точечное дополнение, когда
сессия реально коснулась механики без записи здесь (см. этап 1 протокола
«Конец сессии», скилл `konec-sessii`). Собран одним проходом
10.09.2026; с этого момента дополняется по факту, не проверяется на полноту
целиком.

---

## 1. Персонаж: сборка и производные расчёты

- `module/documents/actor.mjs` — диспетчер: при каждом обновлении актора
  вызывает нужный оркестратор по типу (character/daemon/vehicle/ship/horde/
  formation/squad).
- `module/data/actor/_creature.mjs` — общий миксин схемы «существа»
  (характеристики, навыки, раны, броня по зонам, псайкер, одержимость,
  очки действия) для Персонажа/Демона/Демон-Принца/Миньона.
- `module/rules/character.mjs` + `module/rules/character/{armour,final-pools,
  movement}.mjs` — оркестратор производных Персонажа/Демона/Принца/Миньона.
- `module/data/actor/character.mjs` — схема листа Персонажа (Покровительство,
  Гемункул, Жизненные потребности, пилот Дредноута).
- `module/sheets/actor-sheet.mjs`, `character-context.mjs`, `sheet-helpers.mjs`
  — оболочка листа (сборка контекста, не механика).
- Мастер создания: `module/apps/character-wizard.mjs` (5 этапов одним окном),
  `creation.mjs` (чистые функции Раса→Субраса→Мировоззрение→Архетип),
  `character-start.mjs` (кнопка запуска).
- Стартовые Характеристики (корбук стр. 3–4): `module/rules/starting-characteristics.mjs`
  — Генерация/Сборка (100+Бонусные Очки, +2…+20, +19 за 2, +20 за 3),
  Смещения (+5/−5), «Рядовой»; метод — мировая настройка `creationCharMethod`
  (`module/constants/creation-method.mjs`), Этап 2 Мастера. Бесчестие —
  `rules/starting-infamy.mjs` (+1d5 / +2). Флажок `system.rankAndFile`:
  предикат `rankAndFile` гейтит чемпионские Черты расы (Человек),
  `syncRankAndFileGrants` (apps/mechanics.mjs) пересверяет их после Этапа 2,
  `actorInfamyMax` даёт Рядовому 0 Очков Бесчестия.

## 2. Характеристики, Навыки, Склонности, Опыт/Продвижение

- `module/constants/characteristics.mjs` — Характеристики и ступени Улучшения.
- `module/constants/skills.mjs` (+ `skill-descriptions.mjs`,
  `skill-specializations.mjs`, `skill-specialty-descriptions.mjs`,
  `skill-actions.mjs`) — Навыки и групповые специализации; подписи — как в книге
  (Глава 3), старые названия (Бдительность, Обаяние…) сводит к нынешним
  `currentSkillName` при сравнении (правила рас, Мастерство). Тултипы Навыка,
  группы и специализации собирает `skillTip`/`groupTip` в
  `sheets/sheet-helpers.mjs`. Склонность General выдаётся всем автоматически
  (`charAptitudeSet`). Сторожа: `test/constants/skills-book-table.test.mjs`,
  `skill-names-book.test.mjs`.
- `cannotUntrained` (стр. 57, сноска ², сверка 16.10.2026) — Psyniscience,
  Forbidden Lore и Operate (Aeronautica/Voidship) вообще недоступны
  неизученными (не просто −20); блокировка в `onSkillRoll`/
  `onExtendedTestReroll` (sheets/actor-sheet.mjs) и `rollPsyniscience`
  (sheets/tabs/psychic.mjs). Делегированные/эффект-триггерные пути броска
  (hooks.mjs::genericTest/opposedResponse, horde-sheet.mjs) этой блокировкой
  НЕ накрыты — осознанно оставлено как хвост.
- Встречный тест Навыка (галочка «авто-встречный», wdbc-j814): чем отвечает
  соперник — `module/rules/opposed-skill.mjs::opposedSide` по книге (стр.
  57-61): Скрытность ↔ Внимательность, Обман → Пристальность (маскировка с I →
  Внимательность), Пристальность → Обман, Очарование/Допрос/Запугивание → Сила
  Воли. Прочие Навыки — тот же Навык. Читают `_resolveOpposedAuto` и
  `_sendOpposedRequest` (sheets/actor-sheet.mjs).
- `module/constants/advancement.mjs` — таблицы цены Характеристик/Навыков/
  Талантов по Склонностям.
- `module/rules/advance-category.mjs` — категория цены (Дружественная/
  Нейтральная/Враждебная) для Характеристики/Навыка/Таланта.
- `module/rules/aptitude-binding.mjs` + `apps/aptitude-binding-dialog.mjs` —
  какие две Склонности привязаны к объекту, с ручным переопределением с листа.
- `module/rules/aptitude-overrides.mjs` — расовое/субрасовое переопределение
  Склонности («у Африэль это всегда Дружественная»).
- Склонности (стр. 24, сверка 04.10.2026): Таланты Элитных Архетипов нейтральны —
  `constants/patronage.mjs::isEliteTalent` (по «Специализации» «Элитный архетип: …»
  или по имени из кэша пака), читает `constants/advancement.mjs::resolveTalentCat`;
  число Склонностей — `APTITUDES_TOTAL` (8), деление 4+4 в Мастере — хоумрул
  (`APT_PICK`, apps/creation.mjs). Смена Склонности — выпадающий список панели
  на «Развитии», пересчёт `recalcAllAdvanceCosts`; лимита «раз за историю» нет.
- `module/rules/mastery-targets.mjs` — к чему привязывается Талант «Мастерство».
- Таланты Избегания (стр. 62, сверка главы 3, 18.10.2026): двадцать три Таланта
  сверены с книгой — текст в `system.benefit`, честные `notes`, ключи
  `dodge.core.*`. Логика — `rules/dodge-talents.mjs` (`hasDodgeTalent`, числа).
  Первый проход: Мастер Боя — строки «Числ. перевес» в окне рукопашной атаки
  гасятся по Таланту цели (`sheets/attack/mods.mjs`); Живой Щит — сектор укрытия
  Борьбы 180° и Избирательные атаки (`combat/grapple.mjs::grappleCoverPartner`);
  Кошачье Приземление — `movement-actions.mjs::_resolveFallDamage` (высота −A.b,
  +20 Группирование, не Лежачий, урон в ногу d2); Высокая Защитная Стойка — Вольт
  через Parry(WS) (`_rollVaultContest`); Осторожность — кнопка вкладки БОЙ
  (`combat/caution.mjs`); Оплот — Преимущество Парирования щитом и Баланс 1 для
  Щита Клинков (`combat/defense.mjs`); Скоростная Внимательность — Избегание
  после Бега со штрафом, дистанцию спрашивает диалог (`defense.mjs::
  _speedAwarenessMod`, `action-economy.mjs::canSpendReaction`). Шаг в Сторону —
  эффект `defenseMax` +1. Прилив Адреналина, Трудная Цель, Щит Клинков, Сальто,
  Выстрел Навскидку — сделаны раньше. Второй проход: Освобождение от Пут и
  Ускользнуть — в окне Состязания «Выкрутиться» (`combat/techniques.mjs`; флаги
  `escapeArtist`/`slipAway` ставит `grapple.mjs::grappleTechDef`), Ускользнуть
  ещё и на Уклонении от атаки Захватом (`defense.mjs`, `data-grapple` на кнопке);
  Контрфинт, Чтец Клинков и Пируэт — в `combat/opposed-contest.mjs` (варианты
  сопротивления Финту, переброс через Scrutiny(WS), кнопка Пируэта на Напроломе);
  Отбить Выстрел и Кусака — в `defense.mjs::_performParry`
  (`rules/dodge-talents.mjs::deflectableProjectile`, кнопка «Парировать укусом»);
  Телохранитель — кнопки на карточке атаки (`combat/bodyguard.mjs`); Размашистый
  Танец — `combat/flourish-dance.mjs` (кнопка БОЙ, штраф в окне атаки цели);
  Кувырок — `combat/flip.mjs` (updateActor: Повален стал истиной).
- Таланты Внимательности (стр. 62, сверка главы 3, 17.10.2026): одиннадцать
  Талантов сверены с книгой — полный текст в `system.benefit`, честные `notes`,
  ключи `awareness.core.*`. Всё, что зависит от вида теста Awareness, подано
  галочками в окне теста (источник правил `awarenessTalents`,
  `rules/awareness-talents.mjs`): Усиленные Чувства (+10 на Awareness и
  Scrutiny по выбранному чувству), Дегустатор (+20 нюх / +40 вкус), Воролов,
  Служба Безопасности, Аналитический Взгляд; Успехи после броска меняет
  `awarenessTalentDegrees` (вызывает `sheets/actor-sheet.mjs`), галочка
  Аналитического Взгляда переключает «Бросок с:» на I (`data-set-char`).
  Бой Вслепую — штрафы слепоты/тьмы/дыма в рукопашной вдвое (`sheets/attack/
  mods.mjs`, `sheets/attack-dialog.mjs`, WS-тесты — `awarenessTalentRules`);
  Слепое Зрение — `rules/predicates.mjs::blindsightActive` (Талант и нет шлема:
  `helmetWorn`) входит в «альтернативные чувства» (`rules/blindness.mjs`,
  `conditions.blinded.altSenses`). Шестое Чувство и Избегание Незримых — раньше
  (`rules/unseen-talents.mjs`), Часовой — Конструктор (`kind:"reroll"`). Чуткий
  Сон и Чтение По Губам — честный текст (нет Состояния «Спит»; повествование).
- Таланты Стойкости (стр. 62, сверка главы 3, 18.10.2026): двадцать три Таланта
  сверены с книгой — текст в `system.benefit`, ключи Возможностей
  `resilience.core.*`. Чистая логика — `rules/resilience-talents.mjs`
  (`hasResilienceTalent`, числа; источник правил `resilienceTalents` даёт
  Сопротивление и Декаданс). Пакет A: Крепкое Телосложение — +1 Рана за копию в
  `wounds.maxMods` (`rules/character.mjs`, потолок T.b, +2 не-Космодесантнику);
  Неутомимый — `situational.mjs::fatiguePenalty`/`attackFatigueApplies` (WS, BS,
  S, T, A без штрафа Усталости; окно атаки `attack-dialog.mjs`); Ментальная
  Стойкость — запись «Усталость» (`fatigue-grace.mjs`) и порог обморока
  `resilience-talents.mjs::fatigueFaintThreshold` (расчёт актора, вкладка
  Состояний, лист); Бронник — тумблер на вкладке БОЙ (`combat/armour-monger.mjs`),
  +2 AP через `system.armorBonus` в `rules/character.mjs`, сброс в полночь —
  часы Состояний (`combat/condition-clock.mjs`); Укреплённая Душа — поглощение
  варп-оружия в `combat/damage.mjs` и кубики Выжигания Души в
  `hooks.mjs::_executeSoulBurn`; Настоящая Выдержка — `combat/damage.mjs`
  (`trueGritDamage`); Падай и Перекатывайся — `combat/extinguish.mjs` (тушение
  без теста); Пожиратель Змей — Toxic в `hooks.mjs` и яды/пост-эффекты в
  `sheets/tabs/drugs.mjs`; Сопротивление — теги `fearTest` (`combat/fear.mjs`),
  `poisonTest`/`stunTest` (`hooks.mjs`), `psychicThreat` (сопротивление психосиле
  и Выжигание Души); Декаданс — тег `addictionTest` (`drugs.mjs::rollAddictionTest`);
  Громыхатель — только Преимущество (`kind:"reroll"`). Тесты —
  `test/rules/resilience-talents.test.mjs`, `test/documents/resilience-talents-derived.test.mjs`,
  `test/combat/resilience-damage.test.mjs`, `armour-monger.test.mjs`,
  `fear-resilience.test.mjs`, `extinguish.test.mjs`, `test/sheets/drugs-resilience.test.mjs`.
  Пакет B (там же, `rules/resilience-talents.mjs`): Прикрытие Головы —
  `combat/head-guard.mjs`, окно переноса попадания в голову на руку перед
  поглощением (`combat/damage.mjs`), раз в Раунд (`apps/game-session.mjs`);
  Адская Живучесть — `combat/hellish-resilience.mjs`: Очко Бесчестия → +Cor.b
  поглощения в `damage.mjs`, ActiveEffect на `system.incomingDamageReduction` со
  счётчиком концов Хода (`hooks.mjs`, `updateCombat`/`deleteCombat`); Взор Богов —
  `combat/eye-of-the-gods.mjs`: корзины «рядовые»/«значимый» (флаг актора
  `notableCharacter`, пункт «Значимый персонаж» в «Настройках листа»,
  `sheets/actor-sheet.mjs::_notableEntries`), сброс окна в начале Хода носителя;
  Залегание — `combat/hunker-down.mjs` (кнопка на вкладке БОЙ, метка в
  `rules/turn-flags.mjs`) и `rules/cover-locations.mjs::coverApForLocation`
  (`{ hunker }`: прикрытые части ×2, выглядывающие — обычное AP); Аблативное
  Укрепление — `combat/ablative-hardening.mjs`: поле брони `hardeningCharges`
  (`data/item/armor.mjs`), кнопка «Обслужить (1 ч)» на вкладке СНАРЯЖЕНИЕ
  (`sheets/tabs/gear.mjs`), расход в `damage.mjs` (Разъедающее, Касание Энтропии,
  аблативный мод, Моносеть). Тесты — `test/rules/resilience-talents-b.test.mjs`,
  `test/combat/resilience-b-damage.test.mjs`, `resilience-b-wiring.test.mjs`.
  Пакет C (там же, `rules/resilience-talents.mjs`): Стальная Челюсть (T+0 против
  Оглушения) и Стена (S+0 против падения, на 5+ Успехов против рукопашного приёма —
  ответный сбив) — единая асинхронная точка наложения Состояний
  `combat/status-resist.mjs` (`statusApplyFields`/`offerStatusResist`: берёт патч у
  `conditionApplyFields`, значит иммунитет учтён; спрашивает только когда Состояние
  реально накладывается). Подключена к приёму «Оглушить» (`damage.mjs`), пилюлям
  Критического Эффекта (`crit-effect-parser.mjs::applyCritEffectPill`), свойствам
  оружия (`hooks.mjs::_applyWeaponPropEffect`), Грозному Воплю, Повалить/Напролому/
  Пересилить, падению из седла (`mount.mjs`), Состояниям психосил
  (`rules/on-target-fail.mjs`); НЕ подключена к ручному наложению, добровольному
  падению, падению с высоты, тикам. «Насильно перемещают» не автоматизировано (нет
  принудительного сдвига токена). Последний Рывок / Не Умирать / Боль — Лишь
  Иллюзия — кнопки на карточке Критического Эффекта (`combat/crit-talents.mjs`
  разметка и гашение, `crit-talents-actions.mjs` действия, обработчики в
  `hooks.mjs`; раз на карточку — флаги `combat/card-once.mjs`); Последний Рывок
  откладывает кнопки до конца Хода носителя (`hooks.mjs`, `updateCombat`). Тест
  «смерть от шока» (правило мира, любой персонаж) — `crit-effect-parser.mjs::
  parseShockDeathTest`/`shockDeathButtonHtml`, бросок и смерть —
  `combat/shock-death.mjs` (`killByCondition`); Крепкий Орешек перебрасывает его и
  бросает кубик Кровотечения дважды (`combat/condition-ticks.mjs`). Общий бросок
  «тест +0» — `combat/resilience-test.mjs`. Тесты —
  `test/rules/resilience-talents-c.test.mjs`, `test/combat/resilience-c-status.test.mjs`,
  `resilience-c-crit.test.mjs`, `resilience-c-wiring.test.mjs`.
- Таланты Скорости (стр. 62, сверка главы 3, 17.10.2026): одиннадцать Талантов
  сверены с книгой — полный текст в `system.benefit`, честные `notes`, ключи
  Возможностей `speed.core.*`. Чистая логика — `rules/speed-talents.mjs`
  (`hasSpeedTalent`, стоимости, дистанции). Вскочить — «Встать» за 0 ОД
  (`movement-actions.mjs::declareStandUp`); Технический Трюк — Расклин 1 ОД
  (`combat/clear-jam.mjs`); Быстрая Перезарядка — ОД перезарядки пополам вниз
  (`combat/reload.mjs`); Быстрое Выхватывание/Складывание — Взять/Сложить оружие
  за 0 ОД (`combat/quick-draw.mjs`, неудобная Разгрузка — `constants/rig.mjs::
  inAwkwardRigLocation`, чека гранаты раз в Ход); Прыгун — Прыжок 1 ОД или 0 как
  часть Натиска; Запредельная Скорость и Спринт — дистанции на листе
  (`rules/character/movement.mjs`: Натиск = Бег; Полное = SPD×3,
  `movement.sprintRun` = SPD×12; Усталость за два дальних Бега подряд —
  `movement-actions.mjs::applySprintTurnEnd`); Смена Позиции — карточка на старте
  боя и пункт меню Движения; Прорыв (Прорыватель) — пункт меню, Полудвижение за
  0 ОД в Защитной Стойке со щитом. Полушаг сделан раньше (wdbc-9wvm).
- Трейты существ (стр. 107, сверка главы 3, 18.10.2026): все 53 трейта A-Z
  из таблицы книги сверены с `packs-src/books/core.json`. У всех уже был
  канонический предмет в `packs-src/traits/*.json`, кроме Warp Sight (создан
  заново) — правка текста в 22 канонических предметах (знаки/условия
  перепутаны, выдуманные пункты, пропущенные книжные клаузы — например
  Blunted: было «игнорирует Warp Weapon», а книга и код
  `rules/blunted.mjs::bluntedAppliesToPower` говорят обратное — защита
  работает ТОЛЬКО против психострельбы С Warp Weapon). Пропагировано на 40
  embedded-копий в `packs-src/bestiary/**` для 5 самых разошедшихся (Stuff of
  Nightmares, Daemonic Presence, Sturdy, Sycophant, Bestial) — остальные
  embedded-копии не проходили полным сплошным проходом. Половина трейтов
  (`constants/capabilities.mjs`, `reader:""`) без механики — не трогал: каждый
  кандидат (Quadruped ×2 SPD/Ношение, Sturdy встречные тесты, Fanatic
  перемещение+перехват и т.п.) тянет на отдельный `dbc-capability-cycle`
  проход, список — в комментарии к задаче Sahara `wdbc-x1nz-3-iii`. Два
  трейта (`Bestial`/`Sturdy`) на части акторов несли чужое правило под
  книжным именем — по решению владельца оставлены как есть, задокументировано
  в `notes`.
- **Трейты существ: продолжение, 13.11.2026 (dbc-114 / 55-15).** Перепись
  `constants/capabilities.mjs`: из 344 `trait.*` 248 с пустым `reader`; 145 — Элитные
  архетипы (dbc-4/5/6/15), ~100 — общие и расовые. Часть «заглушек» на деле работает
  по ИМЕНИ Черты, флага нет (внесены в `ALLOWED` ratchet-теста с причиной). Подключено:
  Не От Мира Сего → `fear.immune`; Неумирающий → `poison.immune` +
  `defence.diseaseEffectsImmune`; Аморфный → `weaponPropertyImmunity.snare`; Ползун —
  `terrainIgnore`; Варп-Оружие/Токсичный — `attackProp` естественному оружию; Брутальный
  Натиск — и на Верховой Атаке (`baseIsMountedAttack`); Псайкер у Миньона —
  `minionHasPsykerTrait` → `isPsyker`; Многорукий — +1 Атака за пару рук
  (`hands.mjs::multipleArmsAttackBonus` → `attack-limit.mjs`); **Демоническое
  Присутствие X/Y** — аура на шаблоне Черты (`mechanics.mjs::syncAuraFlag`: радиус по
  `rating2`, ступень Ужаса по X — `rules/daemonic-dread.mjs`); **Псайбер** — кнопка
  «Связать с хозяином» (`apps/psyber-link.mjs` → `psychic-vessel`); **Четвероногий** —
  SPD и Ношение ×2, рейтинг 1 — переключатель режима (`rules/quadruped.mjs`,
  `apps/quadruped-mode.mjs`); **Затопот** — только подсказка в карточке проваленного
  Страха (`rules/stampede.mjs`). Не сделано: Амфибия (нет «воды»), «Слепой» (нет
  постоянного Состояния), руки по рейтингу Четвероногого, сам сдвиг Затопота.
- Трейты, пачки 1–11 (dbc-114, 14.11.2026): **Аморфный** — SPD÷2 вверх (`rules/amorphous.mjs`,
  `movement.mjs`), «Вырваться/Выкрутиться» без теста (`grapple.mjs::attemptAutoEscape`), действие
  «Сменить Размер» (`apps/amorphous-size.mjs`); **Не От Мира Сего** — Подавление
  (`suppression.immune`), Паника (`panic.immune`), силы на разум (`rules/mind-immunity.mjs`, гейт в
  `hooks.mjs`; подтип «Влияющие на разум» у Тзинча и Слаанеш — пустая категория под разметку);
  **демоны** — Кровь Богу Крови и Насмешка над Жизнью (`combat/demon-god-traits.mjs`), Варп-Нестабильность
  (`combat/warp-instability.mjs`), Бестелесный/Фаза (`rules/incorporeal.mjs`, `apps/phase-shift.mjs`, запрет
  атак между планами в `sheets/attack/dialog.mjs`), Чародейский Барьер (щит в `packs-src/shields`),
  Чарующее Присутствие (`rules/alluring-presence.mjs`), Рой (`rules/swarm.mjs`), Крепкий (`rules/sturdy.mjs`);
  **расовые** — Через Боль (`apps/absorb-pain.mjs`), Неприкосновенные, Сслит/Искажённое Тело/Житель Тьмы/
  Перерождённые на готовых способностях; **архетипы** — Момент Гладиатора (`combat/momentum.mjs`,
  переменная `momentum` в формулах), Идущие на Смерть (`rules/morituri.mjs`), Daemonic (+N) как бонус к T.b,
  Структурный Анализ и Отвергни Пламя (`rules/mechanicus-monk-traits.mjs`), Надёжный Вояка
  (`rules/reliable-soldier.mjs`), Кровь Героев и Выступление (`combat/fate-abilities.mjs`), взаимоисключающие
  архетипы Механикус (вид требования `notElite`, `rules/elite-requirements.mjs`). Остальные Черты:
  кнопка-памятка в чате («правило стола») или пометка «ждёт задачу» — список и задачи Sahara в
  `docs/dbc-114-remaining-traits.md`; у каждой Черты в реестре способностей непустой читатель
  (`test/data/trait-capabilities-all-read.test.mjs`).
- Общие Таланты (стр. 62, сверка главы 3, 17.10.2026): девять Талантов группы
  «Общие» сверены с книгой — полный текст в `system.benefit`, честные `notes`.
  Инициативные (Боевое Построение, Чувство Боя, Молниеносные Рефлексы,
  Самая Быстрая Рука, Паранойя) — `rules/initiative.mjs`; Боевое Построение
  соратникам — кнопка-скрипт `shareCombatFormation` (`combat/combat-formation.mjs`,
  отметка `flags.warhammer-dbc.combatFormation`, +1 и I.b вместо A.b до конца
  боя, `rules/combat-formation.mjs`); Паранойя — скрипт «Тайный тест на угрозу»
  (шёпот ГМу). Быстрая Реакция — `rules/rapid-reaction.mjs`,
  `combat/rapid-reaction.mjs`. **За Гранью Человека**:
  `rules/beyond-human.mjs` — привязка к Характеристике (девять книжных, без
  Влияния) в `aptSource`; Unnatural (+1) считает `rules/character.mjs` и
  `rules/unnatural-characteristic.mjs`; на карточке переброса за Очко кнопка
  «оставить первый результат» (`combat/beyond-human.mjs`, данные в флагах
  карточки или в опциях атаки, гасит карточку и возвращает Очко).
  **Мастерство**: `rules/mastery.mjs` — автоуспех за Очко Бесчестия (пункт
  меню Очков на карточке теста, `combat/mastery.mjs`; Успехи = Бонус
  Характеристики, поправки не хуже +0) и «5+ Успехов = Критический Успех»
  (`rules/kind-outcome.mjs`). Требования «Характеристика 70» / «Навык+30»
  разбираются как `anyChar` / `anySkill` в `constants/talent-requirements.mjs`;
  по выбранной привязке их проверяет пикер (`dynamicRequirementGap`).
- `module/rules/duplicate-grants.mjs` + `apps/duplicate-refund.mjs` — что
  делать с повторной выдачей уже взятого Навыка/Таланта (возврат опыта).
- `module/rules/pick-xp-cost.mjs`, `pick-budget.mjs` — цена/бюджет выбора из
  компендиума в опыте.
- `module/rules/friendly-specialties.mjs` — «дружественные специализации»
  Родного мира.
- `module/apps/xp-log.mjs` — Журнал опыта, живое окно.
- `module/sheets/tabs/advance.mjs` — вкладка Развитие на листе.
- Награды за сессию: `constants/session-rewards.mjs`, `rules/session-rewards.
  mjs`, `apps/session-rewards-app.mjs` (окно «Итоги Сессии»): вилки книги
  вводятся числом с подсказками, колонка «Возмещение» (Органичное
  Продвижение) без «Ловит на Лету».
- `module/constants/start-levels.mjs` — стартовый опыт/Бесчестие/Порча по
  уровню игры; `rules/party-xp.mjs` — планка новичка (наименее опытный из
  персонажей игроков), кнопка «Взять как стартовый» на Этапе 4 Мастера.
- `module/rules/xp-shortfall.mjs` + `apps/xp-afford.mjs` — «Взять всё
  равно?» при нехватке опыта на покупку Характеристики/Навыка/Таланта
  (Элитные и Психосилы спрашивают у себя).
- Особые траты Покровительства: `rules/patron-abilities.mjs` — «Атака Ненависти»
  (Кхорн, галочка в окне атаки, `fixedSuccessDeg`) и «Сладкое Страдание»
  (Слаанеш, кнопка на карточке Критического Эффекта, `combat/sweet-suffering.mjs`);
  тексты «Бог обращает внимание на…» — `GOD_ATTENTION` в `constants/chaos-patron.mjs`.
- Снаряжение Элитного Архетипа при покупке — `apps/gear-grant.mjs` (`grantEliteGear`,
  `planEliteGear`): именное — на лист, выбор/категория/ненайденное — шёпотом ГМу;
  стартовые боеприпасы — `rules/equip-shop.mjs::planStartingAmmo` (всегда, флаг
  `startingAmmoGranted`), жертва кибернетики — `sacrificeModPack` (спрашивает оружие/броня).
- Мировая система цен продвижения по умолчанию — Покровительство
  (`constants/patronage.mjs`, DEFAULT_PRICING_MODE).

## 3. Раны, Смерть, Лечение, Аблативный пул

- `module/rules/wounds.mjs` — единая арифметика потери Ран/Критических и
  аблатива (откуда бы урон ни пришёл).
- `module/rules/wound-tier.mjs` — уровень Ранения (лёгкое/тяжёлое/критическое).
- `module/rules/death-save.mjs` — Чудесное Спасение, Божественная Защита,
  Замедленная Анимация (Сус-ан Мембрана Астартес, Сон Героя), Игрушка Богов.
  Цена хаосита — характеристика Inf (inf.base), не пул Очков. Откат удара —
  снимок `flags.preHitWounds` из `rules/wounds.mjs::applyWoundLoss`; причина
  смерти от Состояния — `flags.deathCause`. Божественная Защита до ⏻ Конца
  сессии — флаг `divineProtection`: гейты в `combat/damage.mjs`,
  `applyWoundLoss`, `killByCondition`, движении и Натиске. Диалог и броски —
  `sheets/tabs/death.mjs`.
- `module/rules/ablative-ap.mjs` — общий примитив «−1 заряд аблатива за
  попадание» (мод брони, Роба Чемпиона, Минный Плуг техники).
- `module/combat/ablative-wounds.mjs` — авторегенерация аблатива по Ходу: только
  у «Абсурдно Толстого» и до его 10 (wdbc-x1nz.2.86). Максимум пула — фаза
  initial (`constants/effect-keys.mjs`), иначе кламп обнулял пул.
- `module/combat/secondary-crit.mjs` — Крит. Эффект от урона мимо удара оружием
  (Разъедающее, Проникающее, Калечащее, яд, «X+Провалы», Горение; wdbc-x1nz.2.85).
- `module/combat/damage.mjs` — применение урона (`showApplyDamageDialog`):
  поглощение, локация, критический эффект — центральный расчёт.
- Пробитие Брони (стр. 42, wdbc-x1nz.2.78/.79) — `combat/armor-properties.mjs::
  armorBreachOutcome` (AP после Pen ×2, ×3 против I(Cr), без T.b); помечает
  броню `system.breached` (Sealed, пустотная броня) и пишет итог в
  `flags.warhammer-dbc.lastBreach` цели с id карточки атаки. Эффекты свойств с
  `targetEffect.onBreach` (Rad, Toxic, Сновидение, Погибель) проверяют его в
  `hooks.mjs::_applyWeaponPropEffect`; Shift-клик — наложить вручную.
- Rad (X) (wdbc-x1nz.10): `combat/radiation.mjs::applyRadHit` — X урона в T без
  теста, счёт «10+ за бой» флагом `combatRadiation`, тест T+0 по концу боя
  (`resolveCombatRadiation`, `rules/radiation-combat.mjs`). Решения владельца
  02.10.2026: Демоны/Демоны-Принцы тест после боя не бросают
  (`radiationTestExempt`; «Машину» не исключали — решения нет); по Технике
  радиация бьёт экипаж и пассажиров (`system.stations[].uuid`), один бросок X,
  тот же урон в T каждому; пробитие брони Техники система не проверяет.
- Подвиды урона в скобках книги (I(Cr)/X(Fr)/E(El)/E(Fl)/E(Ls)/C(Tx), wdbc-q0q8,
  12.09.2026) — на уровень точнее широкого `damageType`: `system.damageSubtype`
  у оружия (`data/item/weapon.mjs`), психосилы и её `profiles[]`, техночуда,
  `ccDamageSubtype` встречной атаки Конструктора (wdbc-9zpt); до урона едет
  атрибутом `data-damage-subtype` кнопки «Применить урон» — его кладут все
  окна урона (атака, Орда, Таран/Скакун — I(Cr), Борьба, Дуга — E(El),
  психосила, техночудо, встречная атака; тест
  `test/combat/damage-subtype-sources.test.mjs`), `damageImmunity.subtype.*` (иммунитет),
  `system.absorption.vsSubtype.<подвид>` (AP-бонус, читает
  `combat/armor-properties.mjs::resolveArmorAbsorptionAP`), `ARMOR_PROPERTIES`
  auto-директивы `noApVsSubtype`/`doubleApVsSubtype`/`tripleApVsSubtype`/
  `apBonusVsSubtype` (`constants/items.mjs`) для свойств брони (Conductive,
  Flak, Vulcanized, Flak Lining), Конструктор-вид `kind:"absorption"` (тот же
  AP-бонус, но для НЕ-брони — Мутаций/Черт/Талантов) и `kind:"shieldSubtype"`
  (только `type:"forcefield"`, читается НАПРЯМУЮ с самого предмета щита в
  момент броска — `_rollActiveShield`, не через синтетический ActiveEffect —
  щит либо не срабатывает против подвида (mode:"exclude", Нерушимая Лента),
  либо меняет рейтинг для этого броска (mode:"override", Морозное Сердце)).
  Исключение из общего конвейера: тик Горения (`combat/condition-ticks.mjs`)
  игнорирует броню целиком по умолчанию — свойство `fireproof` даёт точечное
  исключение (собственное AP тела ИМЕННО этого предмета, удвоенное — Броня
  Огненного Дракона).
- `module/sheets/tabs/{death,healing,wounds}.mjs` — UI Смерти, Лечения,
  расчётов Ран на листе.
- Естественное лечение по Календарю (wdbc-x1nz.2.104): режим
  `system.healing.regimen` (Активен/Отдых/Постельный) на листе, медик на
  уходе `system.healing.caregiver`; таблица книги — `rules/healing-clock.mjs`
  (её же читает ручная кнопка диалога), обработчик часов —
  `combat/healing-clock.mjs` в `CONDITION_CLOCK_HANDLERS`. Предел Первой
  Помощи — `system.wounds.lostSinceFirstAid` (растёт в
  `documents/actor.mjs::_preUpdate`). Состояние «Кома» (wdbc-x1nz.2.105) —
  `constants/conditions.mjs`, производно Без сознания → Беспомощен
  (`rules/character.mjs`), снимает Вывод из комы.
- Урон в Характеристики со своим темпом (task 1-8): порции
  `system.charLossPortions` (период, «не раньше», источник, noMagic; hours 0 —
  перманентный) — `rules/char-loss.mjs::charLossPortions*`, `applyCharDamage(…, {portion})`;
  руна Сигиллита — 1 за 8 ч. Кнопка урона в Характеристики из крит-строк и
  психосил — `combat/char-damage-button.mjs`. Зависимость держит урон —
  `addiction.blocksRecovery` препарата, `rules/item-rules.mjs::addictionRecoveryRules`.
- Урон в Характеристики (wdbc-x1nz.2.83): `system.charLoss.<х-ка>` ≥ 0 —
  отдельно от ручного «Мод.» `system.charDamage` (позитивный/негативный эффект стола).
  Писать урон — только `combat/char-damage.mjs::applyCharDamage` (пол 0,
  T = 0 — смерть) или `rules/char-loss.mjs::charLossAddFields` для общих
  патчей; лечить — `charHealFields` (урон по книге, затем старый минус
  «Мод.»). Итог (вычет, пол 0) — `rules/character.mjs`; эффекты нулевой
  Характеристики — производно там же (`ZERO_EFFECTS`), метки Парализован/
  Немота — `rules/condition-mirrors.mjs`; запрет атак при WS/BS = 0 —
  `sheets/attack-dialog.mjs`. Восстановление 1/ч — обработчик `charLoss` в
  `combat/condition-clock.mjs`; блок/замедление — записи правил
  `{ kind: "charRecovery", target, mode: "block"|"period", hours }`
  (Гангрена, Лучевая болезнь — `rules/library/conditions.mjs`).
- Именные: `apps/ablative-ap-shield.mjs` (Роба Чемпиона), `apps/
  psalm-unseen-fortress.mjs` (ресинк «Купола Рефрактора»), `apps/
  sus-an-heal.mjs` (исцеление Сус-ан по игровым суткам).

## 4. Движение и экономика действий

- `module/rules/movement.mjs` + `character/movement.mjs` — таблица SPD×1/2/3/6
  для Персонажа/Демона/Миньона/Принца/Орды.
- `module/rules/encumbrance.mjs` — общий Перевес инвентаря.
- **Три статуса снаряжения (wdbc-6rj, 14.10.2026):** «Используется»
  (equipped/active — эффекты применяются, уже было), «Носится» (при себе,
  без эффектов, умолчание) и «Хранится» (`system.stored`, чекбокс «Хран.» в
  таблицах вкладки Снаряжение — оружие/броня/снаряжение/препараты/
  инструменты/боеприпасы/моды) — вес «Хранится» не входит в Нагрузку
  (`rules/character.mjs`, цикл `totalWeight`), в отличие от первых двух.
  UI-чекбокс есть не у всех типов (Силовые поля/моды — только поле схемы).
- `module/combat/action-economy.mjs` — 2 ОД + 1 Реакция за Ход.
- **Лимит Атак за Ход (стр. 12, wdbc-x1nz.2.30):** `combat/attack-limit.mjs`
  — база 1, Решительность Сражаться при отрицательных Ранах +1, плюс
  редактируемая ГМ-надбавка `system.attackLimitBonus` (строка «Атаки» в
  экономике действий на вкладке БОЙ, wdbc-6rj).
- `module/combat/movement-actions.mjs` — Полудвижение/Полное/Натиск/Бег/Выход.
- **Лимит пути токена за Ход (wdbc-l2urs, 25.10.2026):** путь меряет ядро
  Foundry v14 (история перемещений токена, сбрасывается на начале Хода;
  `preMoveToken` отдаёт `movement.history.cost` + `movement.passed.cost`).
  `combat/path-limit.mjs` — обвязка хуков `preMoveToken` (блок «Лимит пути
  исчерпан») и `moveToken` (категория Хода для Выстрела Навскидку, пробег
  Бегущего); `rules/movement-path.mjs` — чистая арифметика (бюджет = сумма
  объявленных Действий Движения, `grantMoveAllowance` в `movement-actions.mjs`;
  потолок Надёжной Поступи `squat-traits.mjs::sureTreadWalkCeiling`). Настройка
  мира `movementPathLimit` (off/soft/strict). Не блокируются: ГМ, `api`/`hud`/
  `undo`, телепорт, не свой Ход, вне боя, Орда/Техника, верховые, актор с
  флагом `movementLimitOff` (пункт «Лимит пути» в меню Движения, только ГМ).
- **Сдвиги токена, сделанные системой (Sahara task-bbe1, 27.10.2026):** двигать
  токен программно — только `rules/movement-path.mjs::displaceToken`
  (`TokenDocument#move`; action `blink` — телепорт ядра, СТЕНЫ проверяются:
  токен встанет у стены; `walls:false` — action `displace`, сквозь стены. В
  истории ядра оба — телепорт, `walkedMeters` их пропускает и после
  перезагрузки; при `forced:true` — ещё флаг `options.whDBC.forcedMove`). Флаг
  читают: хуки `preMoveToken` (3-й аргумент) и `moveToken` (`operation`) — лимит
  не блокирует, категорию Хода не метит; `combat/free-attack.mjs` — принудительный
  сдвиг НЕ провоцирует Свободную Атаку (и не тратит разовый флаг Выхода из Боя;
  Подавление при новом контакте снимается как обычно); `initMovedFlagTracking` —
  «двигался в этом Ходу» не ставится. Прямой `update({x, y})` писал бы в историю
  ходьбу и съедал бюджет. Свой телепорт токена — `combat/token-teleport.mjs`
  (`pickTeleportPoint`, `teleportToken`: потолок дальности, остановка у стены
  с реальной дистанцией); так двигаются Тень (Wrapped in Chaos), Туманоходец,
  Туманный Прыжок. Возврат Чемпиона Разделения на конце сцены
  (`combat/sundering.mjs`) ещё идёт прямым `update` (вне Хода). Толчки (Пинок с
  Разворота), перевозки, «Пересилить» партнёра система не делает — токен тянет
  стол руками (`dragging`): руками ГМ — не едят бюджет (ГМ отфильтрован), руками
  игрока — с 07.11.2026 (wdbc-98xsv) пункт меню Движения «Следующий сдвиг —
  вынужденный» (`combat/forced-next-move.mjs`; в бою, у типов с лимитом): ровно
  одно следующее перетаскивание не блокируется, не метит «подвигался» и не
  лежит в пройденном пути (`walkedMeters`, `skipMovementIds`); тумблер в памяти
  клиента, гаснет после сдвига и на смене Хода/Раунда, пока включён — плашка
  внизу экрана (`combat/forced-next-move-indicator.mjs`). Запасные пути:
  «Телепорт» (blink) в HUD или снять лимит актору (пункт «Лимит пути», ГМ).
- **Движение по Таланту (Sahara task-bbe1, 27.10.2026):** общий пункт меню
  Движения (в бою, виден носителям). Данные — `rules/talent-moves.mjs`
  (`TALENT_MOVES`: Движение, дистанция, цена в ОД/Реакциях/Очках Трофеев,
  «раз в Раунд/бой», условие из текста); механика — `combat/talent-move.mjs`
  (`declareTalentMove`, диалог `showTalentMoveDialog`). Виды: `walk` — пишет
  дистанцию в бюджет пути (Танец Рассечения; Наёмник Дела — 1-й Раунд раз за бой;
  Скорость Сокола — 1 Реакция Полудвижение / 2 Полное, без Свободной Атаки,
  условие «не двигался» меряется флагом `movedThisTurn` — то же измерение, что у
  Импульсного оружия, ГМ обходит); `teleport` — перенос токена без траты бюджета
  (Туманоходец — P.b м раз в Раунд; Туманный Прыжок — 2 ОД и 1 Очко Трофеев, без
  потолка; стены учитываются). Условие «5+ Успехов» и прочее подтверждает игрок;
  выход из Захвата, свободная атака −30 — вручную (названо в карточке). Не
  подключено, текст не про Движение по своему Ходу: Момент Танца, Пропустить,
  Затопот (Реакция/принуждение чужого токена — двигает ГМ), Со Скоростью Мысли
  (перелёт по звёздной системе), Разрыватель Завесы (уход в Варп), Скорость
  Феникса (позитивный эффект SPD/ОД). Психический Рывок (позитивный эффект SPD/ОД) — своя кнопка на листе
  Таланта: тест W−30+3×эPR, временный эффект +эPR к SPD на этот и следующий
  Раунд (`combat/psychic-sprint.mjs` через `combat/timed-effects.mjs`), скидка
  1 ОД на Полное Движение/Бег/Натиск (`movementApCost`), раз за бой. Вне боя
  бросок разрешён: результат ждёт флагом `psychicSprintPending` и становится
  эффектом 1-го Раунда с началом боя (`processPsychicSprintCombatStart`, хук
  `updateCombat` в `hooks.mjs`).
- **Множители дальности от Черт — на листе (Sahara task-bbe1, 27.10.2026):**
  `rules/speed-multipliers.mjs` (таблица: Почитатели Танца Полудвижение ×2,
  Полное ×3, Натиск ×6, Бег ×12; Акробатическое Мастерство ×2/×4/×8/×14, со
  Спринтом Бег ×28; Разящее Представление Полное ×3, Натиск ×6, Бег ×12) →
  `rules/character/movement.mjs`: дистанция = `max(SPD×1/2/3/6, SPD × множитель)`,
  SPD — текущий после Размера/Перевеса/Стойки/Поваленного/потери ног; до Спринта и
  Запредельной Скорости, поэтому Спринт удваивает уже умноженный Бег. Лучший
  множитель каждой дистанции у нескольких Черт, не сумма. `movement.spdNow` —
  SPD без множителей (`spdOfMovement`): его читают всё, что в книге считается от
  самого SPD, — пул Отскока, Давление и Пересилить (`recoil-pool.mjs::spdMeters`),
  потолок Толкания «до SPD» у Через Силу, Совместного Перемещения и Против Техники
  (`force-move.mjs::forceMoveSpd`; до spd-0 они читали несуществующее
  `movement.spd` и толкали на 0 м), Полушаг, Вольт (поправка Пружинящей Стойки), Карабканье, Перебежка
  (`movement-actions.mjs::duckAndCoverMeters`), подсказки листа и нарративная
  скорость. Обычные кнопки Движения и бюджет пути берут новые числа `halfMove`/
  `move`/`charge`/`run` сами. «Двигался» (`movedThisTurn`) снимается на начале боя
  (`movement-actions.mjs::clearStaleMovedFlags` из `combatStart`): расстановка
  токенов до боя не должна блокировать Скорость Сокола. Ограничение: толчок, который
  стол тянет руками, ставит флаг тому, чей токен потянули.
- **Пулы ресурсов элитных архетипов (20.11.2026):** Жажда Вампира, Очки Вдохновения
  Когитора, Очки Мести Ревенанта — один общий механизм. Пул задают ДАННЫЕ: запись
  Конструктора `kind:"resourcePool"` на Черте/Таланте (`rules/resource-pools.mjs`);
  записи с одним ключом складываются (Черта — база, Стадии Пакта — прибавки к
  максимуму, лимиту траты за Раунд, пополнению). Живой запрос, при выдаче ничего не
  пишется. Значение — `system.resourcePools.<ключ>`, счётчик Раунда —
  `flags.warhammer-dbc.resourcePoolRound`. Ячейка в шапке листа с «+» (пополнение,
  `apps/resource-pools.mjs::gainResource`); траты — цена `capabilityCostPool:"res:<ключ>"`
  у записей `script` (`combat/capability-cost.mjs`, панель «Возможности сейчас»);
  восполнение в начале боя (`hooks.mjs`, combatStart), с новой сценой и в конце сессии
  (`apps/game-session.mjs`). Пул «как Очки Бесчестия» — выбор «чем платить» в общей
  точке `apps/infamy-points.mjs::spendFromInfamyPool` (Порча при этом не выше
  `resPoolAsInfamyCor`); «+10 за очко» — меню карточки теста; «провал → Успех» —
  кнопка в карточке (`apps/infamy-fail-success.mjs`). Сверка с таблицами Стадий —
  `test/rules/resource-pools.test.mjs`. Очки Трофеев и Руны Сигиллитов — старые
  отдельные пулы, на общий механизм не переведены.
- **Очки Трофеев (Sahara task-bbe1, 27.10.2026):** пул `system.trophyPoints`
  `{value, max}` (`data/actor/_creature.mjs`), максимум = P.b у носителя
  (`rules/trophy-points.mjs`, пересчёт в `rules/character.mjs`), ячейка «Трофеи» в
  шапке листа (`hasTrophyPoints`: Собиратель Трофеев, Туманный Прыжок,
  Окончательная Казнь, Отмеченная Добыча, Трофеи Триумфа/Приговора), правка вручную.
  Книга: Собиратель Трофеев — +1 за убитого офицера/чемпиона/чудовище (решает ГМ);
  Трофеи Триумфа — убив достойную цель с Inf 30–59 — 2, 60–79 — 3, 80+ — 4; Трофеи
  Приговора возвращают очко (кнопка ГМа, по усмотрению ГМа между миссиями).
  *Начисление:* смерть цели констатирована (`sheets/tabs/body.mjs::setDeceased`) убийцей-
  носителем — карточка «Трофей» с кнопкой (`combat/trophy-kill.mjs::offerTrophyAfterKill`,
  образец — Жнец); кликает только ГМ, диалог «Засчитать трофей за убитого офицера/
  чемпиона/чудовище?» показывает сумму; сумма (1 либо по Inf цели
  `characteristics.inf.total` при Трофеях Триумфа) и зажим по P.b считает система;
  пишет ГМ прямо в убийцу (ГМ-релей не нужен); раз на карточку (`trophyAwarded` в
  `card-once.mjs`), при отказе ГМа карточку можно решить снова. *Трата:* Туманный
  Прыжок (автоматически, отказ без Очка) и Окончательная Казнь —
  `combat/final-execution.mjs`: кнопка в окне рукопашной атаки (только двуручный хват — Казнь)
  вооружает Extreme(9)/Proven(5) первой атаки серии (Раунд), дальше Extreme на 1 ниже и
  Proven на 1 выше (у оружия с Extreme ниже 9 остаётся его порог: слияние свойств берёт
  меньший порог — `combat/attack-weapon.mjs::mergeExtraProps`); шлюз перепроверяется до
  всех списаний ОД/Реакций, Очко списывается при подтверждении атаки один раз на серию,
  отказ без Очка.
  *Казнь, Страх, Приговор, Добыча (Sahara fear-2, 30.10.2026):* Черта «Казнь» —
  `combat/execution.mjs` + `rules/execution.mjs`: кнопка «Казнь: ещё атака» на карточке
  рукопашной атаки двуручным оружием в двуручном хвате (оружие — двуручное по основному
  хвату `2р`, а не одноручное «1р (2р)»; то же условие у кнопки Окончательной Казни), ГМ
  диалогом решает «достойна ли цель» (Inf правится), по Inf 30–59 — до 2 доп. атак,
  60–79 — 3, 80+ — 4 (ниже 30 — одна); окно атаки той же Базой и Обычной
  Атакой за свободное действие (`techniqueOpts.executionFollow`), серия — флаг актора
  `executionSeries`, пишется на «Бросок!» окна, раз в Раунд и по одной цели, только в бою;
  «не убил» = смерть цели не констатирована. Fear(2) за убийство Окончательной Казнью —
  метка жертвы `lastDamageFinalExecution` (`damage.mjs`) → `setDeceased` →
  `final-execution.mjs::offerFinalExecutionFearAfterKill`: убийца получает копию Трейта
  Fear из пака на 1 Раунд (`rules/temp-grant.mjs`, `expiresAtRound` = Раунд + 1).
  Трофеи Приговора — `trophy-kill.mjs::restoreJudgementTrophy`: «Приговор исполнен»
  на карточке убийства и ⚖ в ячейке «Трофеи»; решает только ГМ, +1 до P.b.
  Отмеченная Добыча — `combat/marked-prey.mjs`: 🎯 в ячейке «Трофеи» отмечает
  выцеленную цель за Очко (ГМ решает «достойна ли»), Преимущество (два броска, лучший)
  на атаки Казни по ней, пока не умрёт или не отмечена другая.
  Не смоделировано: дальность Unnatural Senses «до P км» отмеченной добычи, трата Очков
  как Бесчестия (Собиратель Трофеев).
- **Реестр Талантов/механик с Движением и бюджет пути (27.10.2026):**
  - *пишут бюджет (`grantMoveAllowance`)*: все пункты меню Движения
    (`movement-actions.mjs`: Полудвижение, Лучшая Часть Отваги, Полное, Натиск,
    Бег/Спринт, Выход из Боя, Полушаг, Смена Позиции, Прорыв, Вольт, Перебежка,
    Карабканье, Прыжок, Плавание, Смена Высоты; Локус Стремительности — через
    Полудвижение); Удар Ассасина, Давление, Сканирующее Продвижение, Пересилить;
    Стрельба от Бедра — через `declareFullMove`; пункт «Движение по Таланту» (выше);
  - *внутри уже объявленного*: Жнец (Натиск), Стрельба на Бегу, Прикрывающий
    Огонь (Выход), Ложный Натиск, Размашистый Танец, Запредельная Скорость и
    Спринт (меняют дальность на листе, бюджет берётся с неё), Фронтовой Медик и
    Пролётом (Полудвижения/Натиск — обычными кнопками);
  - *не по Ходу владельца (лимит не действует)*: Отскок/Вольт Реакцией, Смена
    Позиции в начале боя.
- `module/combat/movement-terrain.mjs` — Трудный Ландшафт при Беге/Натиске.
- **Полёт (стр. 30, wdbc-x1nz.2, 18.09.2026):** `combat/movement-actions.mjs`
  — `actorCanFly`/`actorHasFlyer` (гейт по Черте Flyer/Hoverer — Hoverer БЕЗ
  Flyer поднимается только на Приземную), `showFlightDialog` (4 тира:
  `landed`/`ground`/`low`/`high`, флаг `system.movement.altitude`, по
  умолчанию `landed` — явное «не летит», не молчаливый дефолт на Приземную),
  `_syncFlightElevation` (синхронизирует нативный `TokenDocument#elevation`
  — 0 у Приземной НАРОЧНО, не 2 буквальной книги, иначе ложный авто-бонус
  «Положение выше», `tactical-map.mjs::hasHighGround`; 10/25 у Низкой/
  Высокой), `_showFlightLocDialog`+`_resolveFallDamage` (Потеря управления —
  высота падения по таблице, ЗАТЕМ обычная механика Падения: 1d10+высота,
  Группирование, спецправило «успехов больше высоты — 0 урона гарантированно»).
  `movement-terrain.mjs::effectiveTerrainInfo` — Трудный Ландшафт полностью
  снимается на любой высоте полёта (`IN_FLIGHT_ALTITUDES`). Автомодификаторы
  попадания по высоте цели/атакующего (Низкая −10 стрелковой, Высокая —
  блок без Зенитного, рукопашная против Низкой/Высокой недосягаема целиком,
  гасится при равной высоте обеих сторон) — `sheets/attack/mods.mjs`.
  Шаблоны/зоны, построенные на `canvas.regions.placeRegion` (Взрывное —
  `combat/templates.mjs::placeAttackTemplate`, Остаётся — `regions/
  linger-zone.mjs`, Гравитонное — `regions/graviton-zone.mjs`, Вихрь Рока —
  `regions/vortex-zone.mjs`) получают `elevation:{bottom:0, top:радиус}` —
  без него Region у Foundry по умолчанию бесконечен по высоте (подтверждено
  по исходнику `region.mjs`), и персонаж, летящий НАД зоной на любой высоте,
  засчитывался бы попавшим наравне со стоящим в ней; граница «сфера радиусом
  с саму зону» — не буква правила, книга её текстом не даёт, это чтение.
  Трудный Ландшафт (`regions/difficult-terrain.mjs`) сюда НЕ входит — у него
  свой механизм игнора (флаг высоты полёта, не elevation региона), зона
  рисуется ГМом вручную и не привязана к конкретному радиусу оружия.
- **Скорость в полёте (Flyer/Hoverer (X), сверка Гарпии 28.09.2026):**
  `rules/flight-speed.mjs::flightSpeedOf` — в воздухе SPD = X вместо Ag.b+Размер
  (`rules/character/movement.mjs`, надбавки «пешком» не прибавляются); X
  формулой (Flyer (A.b×2)) — флаг `ratingFormula` на Черте (`rules/trait-grant.mjs`),
  считается от текущих Бонусов. Limited Lift — `rules/limited-lift.mjs`,
  `system.encumbrance.flight` (Ношение для полёта без S брони, груз с весом
  силовой брони), запрет взлёта в `showFlightDialog`. Hollow Bones —
  `rules/hollow-bones.mjs` (T.b вдвое против I(Cr) в `combat/damage.mjs`).
- Визуализация: `combat/range-cells.mjs`, `range-rings.mjs`,
  `reachable-cells.mjs` (подсветка клеток по Dijkstra).
- Доп. ходы/действия: `combat/snapshot.mjs`, `assassin-strike.mjs`,
  `extra-turn.mjs`, `last-actor.mjs`, `middle-of-the-hunt.mjs`,
  `devourer-of-time.mjs` (Пожиратель Времени — один доп. Ход в конец
  инициативы после захвата Врасплох, снимается сменой Раунда; полудействие
  жертв — долг ОД на их следующий Ход, гасится в resetActionEconomy).

## 5. Бой: конвейер атаки/защиты, состязания

**Конвейер теста (общий, не только бой):**
`module/rules/resolve-test.mjs` (фазы 1-3), `kind-outcome.mjs`, `roll-outcome.
mjs`, `roll-mods.mjs`, `test-kind.mjs` (+`test-kind-widget.mjs`), `difficulty.
mjs`, `extended-test.mjs`, `delegate-test.mjs`, `reroll-pick.mjs`, `assists.
mjs`, `match-context.mjs`, `situational.mjs`, `initiative.mjs`; `documents/
combatant.mjs` (бросок Инициативы с Преимуществом). «Провалил на N+ Провала —
последствие»: общий реестр `rules/fail-degree-triggers.mjs` (порог, область,
исключение Крит. Провала, Возможность), исполняет `kind-outcome.mjs`
(`FAIL_DEGREE_HANDLERS`); первая запись — Инфернальная Воля (wdbc-1rno.22).

**Конвейер атаки:** `combat/attack.mjs` (оркестратор) → `attack-weapon.mjs`
(профиль/хват/боеприпас) → `attack-threshold.mjs` (порог) → `attack-outcome.
mjs` (попадания/локация/урон) → `attack-card.mjs` (карточка чата);
`crit-effect-parser.mjs` (разбор крит-таблиц в счётчики). UI:
`sheets/attack-dialog.mjs` + `sheets/attack/{dialog,form,markup,mods,
selection}.mjs`, `combat/aim.mjs` (прицеливание кликом по канвасу).

**Защита:** `combat/defense.mjs` (Уклонение/Парирование), `combat/cover.mjs`
(авто-детект укрытия), `combat/evasion-pool.mjs`, `combat/hand-shield.mjs`,
`combat/shield.mjs` (силовые щиты, d100 против рейтинга).

**Прицеливание (wdbc-1rno.5, 16.09.2026):** Полу-/Полное — настоящие HUD-
действия (`combat/aiming-action.mjs::aimMenuItems/declareAim`), тратят ОД
(`rules/aiming.mjs::aimApCost`) вместо бывшей радиокнопки в диалоге атаки без
расхода вовсе (это был баг основного конвейера, не «не смоделировано»).
Бонус хранится как `actor.system.aiming` — читает `attack-dialog.mjs`, не
зная, откуда оно взялось; тратится любым действием актора, кроме следующей
Атаки (`action-economy.mjs::_maybeClearAiming`, `combat/damage.mjs`).
Модификаторы цены/бонуса — по одному файлу на источник: `rules/aim-focus.mjs`
(продление на все стрелковые атаки до конца следующего Хода за Реакцию),
`rules/tracking-aim.mjs` (бесплатный P+0 гасит штраф «Цель Бежит»),
`rules/cold-eyes.mjs`/`blessing-of-magnus.mjs`/`psalm-of-guidance.mjs`
(бесплатное/дешёвое Прицеливание — Холодные Глаза, Благословение Магнуса,
Псалом Наставления). Не путать с `combat/aim.mjs` — прицеливание КЛИКОМ
мыши для выбора цели атаки, другая вещь несмотря на созвучное имя.

**Незримое (wdbc-1rno.2, 16.09.2026):** атака типа Незримое (стр. 32) реально
блокирует Уклонение/Парирование, пока цель не засекла её — `rules/
unseen-attack.mjs` (wp.unseen structural-флаг оружия/психосилы/Техночуда,
`isUnseenDetected` — три канала: реактивный тест, персистентное Ноосферное
Сканирование, пассивное Варп-Зрение/hasWarpSight, радиационный канал/
hasRadiationDetection) + `combat/unseen-attack.mjs` (`_performUnseenDetect`
реактивный тест, `_performUnseenBypass` — Sixth Sense/Music of Battle тратят
Очко Бесчестия вместо теста) + `attack-card.mjs::defenseSection` gate (кнопки
disabled+data для клиентского разблока, `hooks.mjs`). Талант-слой (частично) —
`rules/unseen-talents.mjs`: Blind Fighting (−20 без засечения в рукопашной),
Backstab (×2 кубика урона), Sniper Assassin (продлённая лестница доп. кубиков),
Blindside (target-scoped метка), Defensive Rider (редирект НЕ работает против
Незримого), Hair Trigger (см. «Караул» ниже — реализован 16.09.2026). Честно
не смоделировано: призыв оружия Точным Телекинезом/Клинками Силы + третий
класс «частичного Незримого» (wdbc-1rno.28).

**Скрытная Атака/Врасплох (wdbc-1rno.3, 20.09.2026):** facing-детект
Незримого — `combat/facing.mjs::isOutsideDefenderView` (см. п. 8, «Тактическая
карта»), исключение для Janus (`rules/janus.mjs`). Per-attack галочка «Цель
Врасплох» доведена до именованного `attack.mjs::targetSurprised` (id
`atk-mod-surprised`, `sheets/attack/mods.mjs`→`form.mjs`→`dialog.mjs`, тот
же приём, что `hiddenAttack`) — читают `rules/quiet-elimination.mjs`
(+1 куб урона/тихая смерть по ЛЮБОМУ оружию при Врасплох, +10 к атаке
независимо от Врасплох с ножом/игольчатым/осколочным пистолетом —
situational авто-мод) и Rapid Reaction (п. 9, «Состояния» — другой,
несвязанный книжный пункт под тем же словом). Взор Неизбежности/Gaze of
Inevitability (Дар Нургла, `rules/gaze-of-inevitability.mjs`) — пассивная
половина: `combat/defense.mjs` комбинирует Порог Уклонения/Парирования с
W−10 (`rules/test-kind.mjs::combinedThreshold`), если защищающийся видит
глаза атакующего-носителя (геометрия `vision-target.mjs`), провал снимает
все Реакции — единственная находка сессии, тронувшая общий конвейер
защиты напрямую (не через facing-детект выше). Честно не смоделировано:
слежение за позицией/обзором весь Ход атакующего (только снимок на момент
атаки), ветка «+30 Врасплох» самой Скрытной Атаки (по-прежнему ручная
галочка ГМа).

**Караул/Overwatch (wdbc-1rno.27/.37, 16.09.2026):** действие «стрелять вне
своего Хода по врагу, вошедшему в объявленный сектор», реализовано с нуля —
`rules/overwatch.mjs` (бюджет Одиночных ½BS.b(окр.▼), капается наибольшим
RoF; правило «Очередь расходует Караул целиком, Одиночный — 1 из бюджета»),
`rules/simultaneous-action.mjs` («Одновременные Действия», core.json у
«Задержка» — сравнение Ag/Инициативы, кто действует первым), `rules/
hair-trigger.mjs` (пометка «следующий выстрел — Незримый», тот же примитив,
что Hidden Threat) + `combat/overwatch.mjs` (Foundry-обвязка: HUD-пункты
«Караул»/«Сканирующее Продвижение» по образцу `aiming-action.mjs`, реактивный
`Hooks.on("updateToken")` на движение врага в сектор — геометрия через уже
существующий `rules/facing.mjs::isWithinArc`, ручная кнопка «Стрелять из
Караула» для условий, которые движок не детектирует, тест Подавление+20 —
`combat/suppression.mjs::rollSuppressionTest`). Три Таланта-потребителя
подключены тем же проходом: Vigilance/Бдительность (реагирующий сравнивается
по max(Ag,P)), Hair Trigger/Палец на Спуске (встречный тест — за столом,
кнопка только фиксирует исход), Scanning Advance/Сканирующее Продвижение
(Полудвижение+Караул одним полным действием, сектор до 90°). Честно не
смоделировано: Легаси-Мутация Оружия Наследия «Терпение» (не История —
это Мутация таблицы характера «Бдительное», `constants/legacy-weapon.
mjs:154`, «+30/всегда первый в Карауле»; не путать с Мутациями/Дарами
ПЕРСОНАЖА от Порчи — две разные системы, см. wdbc-1rno.41). Машиночитаемое
поле у неё есть (`system.legacy.mutations[]` — `{name, text, roll,
character}`), просто никакой combat-код его пока не читает; стрелковая
половина вайрится примитивами Караула без новой архитектуры, рукопашная
ждёт отсутствующего в системе действия «Задержка».

**Состязания/захват/верхом:** `combat/techniques.mjs` (диспетчер опросного
диалога `_showContestDialog` для Повалить/Финт/Давление/Напролом/Обезоружить/
Заломить), `combat/grapple.mjs` (Борьба), `combat/mount.mjs` + `rules/mount.
mjs` (верховой бой), `combat/tactical-map.mjs` + `rules/tactical-map.mjs`
(база/дистанция/контакт). Встречный тест всех Состязаний (wdbc-x1nz.2.73) —
`combat/opposed-contest.mjs`: инициатор бросает Навык (Ранг в пороге,
`techDef.skills`), противник жмёт «Сопротивляться» в его карточке
(`techDef.resist`, `resistMods`, `resistRolls`), сравнение
`rules/test-kind.mjs::resolveOpposed`, эффект (`onSuccess`) исполняется у
клиента инициатора (сокет `contestResolved`). Борьба (wdbc-x1nz.2.74-.77):
роли Атакующий/Цель (`grappleRole`), руки в Захвате (`grappleHands`,
занимают руки в `rules/hands.mjs::handsOccupied`), Сжать — штраф в Ход Цели
(`rules/turn-flags.mjs::turnStartSqueezeCarryOver` → `rules/situational.mjs`),
гейты атаки/Движения/Уклонения по роли (`grappleAttackBlockReason`,
`grappleMoveAllowed`, `grappleDodgeBlockReason`), +20 чужим атакам по
сцепившимся (`sheets/attack/mods.mjs`), авто-выпуск при Оглушении/Ступоре/
Беспомощности (`maybeAutoReleaseGrapple`, hooks.mjs), укрытие друг другом
±45° с перенаправлением попаданий (`grappleCoverPartner` → attack.mjs
`grappleCoverHits`).

**Финт/Давление/Напролом (wdbc-x1nz.2.65, 20.09.2026):** эффект победы в
состязании раньше нигде не применялся (бросок засчитывался и всё). Теперь —
`combat/feint-press.mjs` (`feintBlocksEvasion` — Финт реально запрещает
Уклонение/Парирование цели до конца её следующего Хода через пару флагов
attacker↔target, снимается `clearFeintAtTurnEnd` в `hooks.mjs`; Давление даёт
только текстовую подсказку дистанции, авто-толчок не реализован) и
`combat/bulldoze.mjs` (Напролом — штраф/запрет по Размеру цели, подавление
Свободных Атак через существующий `disengageActive`, Повален+Пинок на 5+
успехах). Честно не смоделировано: Напролом против ОЧЕРЕДИ из нескольких
врагов одним броском — `_showContestDialog` рассчитан на одного оппонента,
для честной реализации нужна отдельная архитектура (см. заголовок
`bulldoze.mjs`).

**Приёмы и Стойки (wdbc-x1nz.2.66, 22.09.2026):** эффекты сверх WS/
Уклонения/Парирования теперь реализованы почти все. Взмах — запрет
Избирательной атаки (форсированный `#atk-aim`, `attack-dialog.mjs::
forcedAimValue/aimLocked`). Пила — гейт по свойству оружия
(`requiresWeaponProps`), ½S.b урона (тот же слот, что у Обратного Хвата),
Rng→0, игнор силовых щитов-куполов (`damage.mjs::_rollActiveShield`
читает `wp.ignoreDomeShields`). Оглушить — тот же форс `#atk-aim`
(«Голова»), игнор Primitive, конверсия непоглощённого урона в Оглушение
(`damage.mjs::stunManeuver`, ⌈netDamage/2⌉ Раундов через уже существующий
`conditionApplyFields`). Захват — `combat/grapple.mjs::
resolveGrappleSuccess` (встречный тест Athletics vs Athletics вместо
безусловного попадания через `_showContestDialog`, запрет против целей на
2+ Размера), альтернатива штрафу Парирования −30 — банк Успехов
(`evasion-pool.mjs::spendPoolSuccesses`, тот же банк, что у Отскока/
негации попаданий). Повалить — новый `combat/knockdown.mjs` (авто-Ничком,
доп. урон на 5+ на выбор, штраф по Размеру); `_showContestDialog` получил
`techDef.allowedChars/charLabels` — сужает общий 10-характеристичный
дропдаун до Athletics(S)/Acrobatics(A) книгой, не любой характеристики.
Стойки: Защитная (Полное действие вместо Полудействия + запрет Натиска при
щите), Прикрывающая (`free-attack.mjs::coveringDefendersOf` — союзное
зеркало `enemyContactTokenDocs`, штраф −20 атакам по прикрытым союзникам +
триггер свободной атаки через `offerFreeAttack`), Пружинящая (SPD+2 Вольту
— `movement-actions.mjs::vaultHalfMove`, −10 тестам S — новый ситуативный
авто-мод `rules/situational.mjs::springingStrengthPenalty`), Частокол
(HUD-кнопки Натиск/Бег гейтятся `MELEE_STANCES[*].noCharge/noRun`, не
только пилюля диалога атаки), «только в пешем бою» учитывает высоту полёта
(`system.movement.altitude`, не только `isMounted`). Новый
`combat/recognize-stance.mjs` — Awareness(WS)+20 раз в Раунд, автоуспех на
Пределе 75+, раскрывает чужую Стойку. Честно не смоделировано: очерёдность
действий по инициативе (Частокол/Захват) и «поле зрения»/линия видимости
(`recognize-stance.mjs`) — решает стол.

**Приёмы и Стойки — фильтр доступности и доводка Прикрывающей (22.09.2026,
wdbc-x1nz.2.66.14/.15/.16):** диалог атаки уже прятал недоступные Приёмы/
Стойки из списка (категория оружия/Баланс/Тренировка/пешком) — но отдельная
персистентная панель «Стойка» на вкладке БОЙ (`character-context.mjs::
combatStanceOptions`, кнопки `.technique-btn-stance`) показывала все 6 Стоек
без этого фильтра. Общая логика вынесена в `rules/melee-stance-gate.mjs::
meleeStanceAllowed` — подключена и в контекст листа (список кнопок), и
вторым рубежом в клик-обработчик `tabs/combat.mjs` (на случай устаревшего
рендера листа у другого клиента). Заодно найден и убран мёртвый код: панель
«База» на той же вкладке была снята с разметки ещё 29.08.2026 (осознанно —
База выбирается в диалоге атаки, у «Натиска» есть быстрая кнопка на панели
ДВИЖЕНИЕ), но `combatBaseOptions`/`.technique-btn-base` в JS остались
неубранными. Прикрывающая Стойка (`free-attack.mjs::friendlyContactTokenDocs`)
решением стола расширена: Neutral-диспозиция защищена наравне с Friendly —
но симметрично по лагерям (обе диспозиции в {Friendly,Neutral}, либо обе
Hostile), не «любой Neutral рядом с кем угодно».

**Длина Оружия (wdbc-x1nz.2.67, закрыт 22.09.2026):** книжный раздел про
числовой Rng рукопашного оружия (стр. 39) раньше нигде не читался — теперь
все 5 книжных правил реализованы. `constants/combat.mjs::meleeEffectiveRange`
(база профиля/выбранной длины + Хват + Приём: Выпад +1, Пила →0) и
`rules/weapon-length.mjs` (`longerWeaponBonus`, `chargeTargetDodgeBonus`,
`closeQuartersPenalty`, `extendedReachCells`/`meleeContactDisplay`). Бонус
атакующему за более длинное оружие и штраф вблизи для Rng≥6 — автогалочки в
`sheets/attack/mods.mjs`; бонус Избегания цели при Натиске на оружие короче
на 3+ — живой пересчёт на сабмите формы (`sheets/attack/selection.mjs::
resolveSelection`). Расширенный Базовый контакт для Rng 8/9 (`wdbc-x1nz.2.
67.1`) — бейдж диалога атаки читает `meleeContactDisplay`, не трогая общий
`rules/tactical-map.mjs::contactType()` (сознательно, blast radius). Выбор
длины оружия за атаку (`wdbc-x1nz.2.67.2`) — поле `system.rangeMin` на
предмете (weapon.mjs), пилюли «Длина» в диалоге атаки, показываются только
когда `rangeMin>0 && rangeMin<range`; content-проход по всем 16 книгам
(только 3 реально содержат диапазоны Rng — core.json, chaos.json,
machines.json) плюс починка сопутствующего старого бага `range=0` у оружия
демонов/Дредноутов (`wdbc-x1nz.2.67.2.1`/`.2.1.1`).

**Хваты рукопашного оружия (wdbc-x1nz.2.68, закрыт 22.09.2026):** сверка
раздела «Хваты» (стр. 39, `constants/combat.mjs::GRIPS`) с книгой нашла 4
числовых расхождения и 1 несовпадение пака. «1р» давал +1 Rng ВСЕГДА, а
книга — только как вторичному хвату (перехват двуручного одной рукой);
`meleeEffectiveRange` получил параметр `isSecondary` (только вызов из окна
атаки, `sheets/attack/selection.mjs`, реально его вычисляет — остальные 3
вызывающих места читают основной хват оружия, `isSecondary=false`).
Попутно найден и починен третий баг того же хвата: «Баланс −1» (`secBal`)
был заведён в данных, но `gripEffects()` его не читал — Порог Парирования
не менялся; добавлено `balMod` (относительный мод, в отличие от `balSet` —
абсолютной подмены у Бл/Хв), подключено в `combat/defense.mjs::parryProfile`.
«2р» вторичный → +10 Оглушить/Повалить и «Об» → +10 Финт — новая
`gripManeuverBonus()`: Оглушить читает `selection.mjs` (обычный WS-манёвр),
Финт/Повалить — отдельные Состязания, бонус подсказан в `defaultMod`
диалога (`sheets/tabs/combat.mjs::contestGripBonus`). Длинные Руки (Размер
1+ увеличивает максимальную дальность, не минимальную) — новый параметр
`sizeBonus` у `meleeEffectiveRange`, исключены Ног/Гол/Зуб/Хв/Щуп (книга
явно исключает голову/ногу/укус; хвост/щупальце — не рука по тому же
принципу, книга их не описывает вовсе). Пак: `Parasitic_Bite` grips
«Рот»→«Зуб» (нераспознанный хват съедал 1 руку из бюджета за укус).
**Ловушка, пойманная тестами до коммита:** два разных фоллбэка «хват не
задан» в кодовой базе — `parseGrips(...)[0] ?? null` (данные) против
`currentMeleeGrip()`'s `parseGrips(...)[0] || "1р"` (rules/hands.mjs) —
если сравнивать их напрямую для isSecondary, любое оружие без заполненного
`sys.grips` ложно считается «вторичным хватом 1р». При написании новых
мест, сравнивающих «текущий хват» с «основным хватом оружия», брать
фоллбэк `|| "1р"` с ОБЕИХ сторон сравнения, не `?? null` ни с одной.

**Типы Рукопашного Оружия (core.json, разд. «Типы Рукопашного Оружия» +
«Безоружный Бой», 22.09.2026):** книжный раздел про типовые особенности по
`system.meleeCategory`/`system.meleeSubtype` (Булава/Топор/Молот/Крюк/Когти/
Кистень/Кнут/Посох/Меч-Рапира/Сабля/Кулак-Кулак.Б/Щит/Укус) не читался нигде
вообще. Статические бонусы/штрафы атаки — `sheets/attack-dialog.mjs`
(baseParts-строки Булава +10/Крюк −10/−15, Рапира −10 к штрафу Избирательной
за отказ от +1 Rng Выпада, Сабля отмена +20 Верховой Атаки) и `sheets/attack/
selection.mjs` (`swordSubtypeBon` — Рапира +10 Выпад/−10 Взмах, Сабля
наоборот). Урон/эффекты попадания — `combat/attack.mjs` (Молот/Топор +1d10 и
Concussive/Felling по лежачей/«у стены» цели — галочка `atk-target-against-
wall`, «лежачая» авто по `conditions.prone`; Когти.Р +1 Dmg за нечётный
Успех кроме первого — `flatBonus`, гейт по хвату «Л»/«П+Л»; Кнут — Snare(−2)
опциональной кнопкой при попадании в конечность) и `combat/draw-action.mjs::
resolveFlailMeleeFumble` (Кистень/Кнут — Критический Промах бьёт по себе в
случайную часть тела, Кнут без S.b). Реакция «Повалить» на 3+ Успеха
Крюком/Избирательное в Ногу Посохом — `attack-card.mjs::
reactionKnockdownSection` + `hooks.mjs::.wh-reaction-knockdown-btn`
(переиспользует готовый `combat/knockdown.mjs`). Занятость руки Когти.Р
(хват «Л»/«П+Л») была багом молчаливо игнорировавшим правило — `rules/
hands.mjs::MELEE_GRIP_HANDS` поправлен на 1 руку (было 0). Борьба: Укус
теперь автопопадание без WS/BS-теста (был баг, шёл полным броском) и
Заломить с экипированными Когтями бьёт их формулой урона вместо
фиксированного 1d5+S.b (deg=1) — оба `combat/grapple.mjs::_doBite/
_resolveWrenchSuccess`. Безоружное Парирование (раздел «Безоружный Бой», не
«Щит») — новая механика (раньше не было вовсе ни для одного оружия): −20
голым рукам против «полноценного» оружия, экземпция Кулака.Б
(`meleeSubtype:"Кулак.Б"` на интегральной атаке) только против R/E(+Power
Field); Силовое поле атакующего против безоружной защиты — 1-75 бросок,
попадание в парирующую конечность (по Хвату: Рука/Нога/Голова) своим S.b —
оба `combat/defense.mjs::_performParry`. Остальное правило (wdbc-x1nz.2.69-.72)
— `combat/unarmed-combat.mjs`: +20 вооружённому против безоружной атаки,
кнопка «Ответный удар» за 2 Успеха (урон своего оружия с S.b атакующего,
списывается из пула Избегания), силовое оружие против безоружной атаки бьёт
атакующего в конечность вместо «оружие уничтожено», стрелок без рукопашного
Парирует стволом по профилю «Ударить оружием» (Bl −1/−2, безоружен только
против безоружной атаки). Профиль «Ударить оружием» (`combat/weapon-profiles.mjs`)
несёт штраф атаки −10/−20 (строка порога в окне атаки), Дл. винтовка —
свойство `longRifle` на предмете, Закреплённое тяжёлое (и стрелявшее из
Закрепления в этом Ходу, флаг `firedBracedHeavy`) профиля не даёт. Щит:
арка 180° и Primitive-броня щита потребовали новых derived-полей
`system.absorption.{noShield,shieldSourceLoc,shieldPrimitiveLoc}`
(`rules/character.mjs`, источник — `combat/hand-shield.mjs::
shieldCoverageByLocation`) и галочки «Цель вне арки щита» на кнопке
применения урона (`attack-card.mjs`/`hooks.mjs` → `combat/damage.mjs`,
параметр `shieldOutOfArc`); слепота от прикрытия головы щитом переиспользует
готовый `isBlindedActor`-путь (`attack-dialog.mjs`).

**Сабля, вторая атака Верховой Атаки (wdbc-f6j9y, 22.09.2026):**
`combat/sabre-second-attack.mjs` — отказ от +20 взводит метку
`sabreSecondAttackPending` (оружие + токен первой цели); кнопка карточки
открывает окно атаки с `techniqueOpts.sabreSecondAttack`: База зафиксирована
(`selection.mjs`, `forcedBaseKey`), без ОД и вне Лимита Атак
(`sheets/attack/dialog.mjs`), другая цель обязательна; метка сгорает концом
Хода (`hooks.mjs`) и страховочно в `rules/turn-flags.mjs`. «На пути» не
проверяется — геометрии пути нет.

**Естественное оружие из Черт/Даров (wdbc-o368c, 22.09.2026):** запись
`integralAttack` (`apps/mechanics.mjs`) + `rules/integral-rating.mjs`: «X» в
уроне оружия-образца (и Pen по флагу `penetrationFromRating`) — из рейтинга
источника, пересчёт при смене рейтинга (`warhammer-dbc.mjs`, updateItem);
`equipOptional` — выбор галочками при получении (флаг `integralChosen`);
`grappleOnly` — Укус (X) скрыт из HUD/БОЙ, пока нет второго укуса. Образцы —
`packs-src/weapons/Интегральные_атаки/` (Укус (X), 7+7 профилей Natural/Deadly
Natural Weapons). Дары Одержимости (Пасть, Огромная Пасть, Рога, Звериные
Ноги) — свойства оружия `invocationNaturalWeapon`/`invocationNaturalDamage`
(`rules/invocation-natural.mjs`, рейтинг DNW из `constants/possession.mjs::
MANIFEST_TABLE`). Не смоделировано: «Рога только после Натиска», «Укус как
единственная атака Хода».

**Связан в Рукопашной (wdbc-x1nz.2.64, 20.09.2026):** персонаж в базовом
контакте с враждебным не мог быть ограничен в стрельбе НЕ по рукопашной, и
промах по цели в чужой рукопашной не рикошетил. `combat/free-attack.mjs`
(`lockingContactTokenDocs`/`allContactTokenDocs` — контакт, отфильтрованный
по классу оружия рукопашное/пистолет) + `sheets/attack/mods.mjs`
(`lockedByEnemies`/`targetLocked` — автофейл стрельбы вне рукопашной и штраф
−20 по цели в чужой рукопашной) + `combat/attack.mjs` (`misfireHits` —
промах по заблокированной цели рикошетит в случайного участника контакта,
d100, новый бросок урона/локации) + `attack-card.mjs::misfireHitsSection`
(кнопка применения урона через существующий `data-force-target`, без
ре-таргета ГМом).

**Клин и Надёжность (wdbc-x1nz.2.61, 20.09.2026):** обычное оружие не
клинило вовсе. `combat/clear-jam.mjs::rollRestoreJammedAmmo`/
`clearJamOption` (Расклин — тест на восстановление патронов, не мгновенный),
`data/item/weapon.mjs` (`jammedAmmo`), Предел −2/Very Unreliable 81+ —
`combat/weapon-properties.mjs`.

**Подавление/Укрытие/Взрывы (wdbc-x1nz.2.62/.63, 20.09.2026):** рукопашники
были не подвержены Подавлению, укрытия не деградировали и не давали
множителя против Blast. `combat/suppression.mjs` (рукопашный охват),
`combat/damage.mjs` (`combinedCoverBase`/`blastCoverMult` — ×2/×3/×4 против
Blast по типу урона; деградация укрытия при `penetration >= manualCover`),
`combat/attack-outcome.mjs` (`bonusDamageDice` — +1d10 X-Dmg Blast в тесном
помещении).

**Мораль/Страх/Подавление:** `rules/morale-test.mjs`, `combat/suppression.
mjs`, `combat/intimidate.mjs`, `combat/fear.mjs`.

**Встречный тест — накопленный бонус по цели:** `rules/personal-adaptation.
mjs` (Персональная Адаптация, Тзинч — +5 к Порогу за каждый встречный тест
против ТОЙ ЖЕ цели, капируется Cor.b, срок 9 лет), подключена в ОБОИХ
местах разрешения встречного (сторона-инициатор — `rules/kind-outcome.mjs`;
сторона-ответчик — `sheets/actor-sheet.mjs::_maybePostOpposedComparison`,
uuid инициатора прокинут через `hooks.mjs::"opposedResponse"`).

**Именные боевые способности (по одному файлу на Талант/Дар/Черту)** — если
ищешь конкретный корбук-приём и не нашёл выше, он почти наверняка здесь:
`adjutant.mjs` (Командование, переброс для Командира), `adrenaline-rush.mjs`,
`arc.mjs` (Дуга — цепной удар), `avatar-of-slaughter.mjs`, `blade-shield.mjs`,
`bow-to-audience.mjs`, `counter-attack.mjs` (встречная атака), `deadly-
effectiveness.mjs`, `death-dance.mjs`, `dodge-advantage.mjs`, `dominator.mjs`,
`distilled-torment.mjs` (Дистиллированная Мука), `dread-wail.mjs` (+`apps/dread-wail-dialog.mjs`),
`noise-marine.mjs` (Шумовой Десантник: Боль Это Наслаждение, Песнь Отчаянья, Стена Диссонанса, Спой Мне!, Нектар Богов; чистая часть и Пьянящий Рёв — `rules/noise-marine.mjs`),
`plague-marine.mjs` (Чумной Десантник: Отвратная Физиология, Заразные Миазмы, Жёлчный Плевок, Благословенный Гноем, Ходячая Пустошь, Кузнец Гнили, Славная Ржавчина, выбор болезни Чумным Садовником; чистая часть — `rules/plague-marine.mjs`, Область заражённой местности — `regions/wasteland-zone.mjs`),
`khorne-berserker.mjs` (Берсерк Кхорна: Гвозди Мясника — карточка срыва «W+10 или Ярость», Красная Полоса, Ему Не Важно — Реакция на Яростный Штурм, Кровавое Подношение, Подношение Черепов, Закалённое в Крови, Окрась Всё в Красный; чистая часть и источник правил `khorneBerserker` — `rules/khorne-berserker.mjs`; Неостановимый Гнев — `crit-talents-actions.mjs`),
`rubric-sorcerer.mjs` (Колдун Рубрики: Рубрика Аримана — два броска на Прорыв и Мутации, тест W−30; Щит Рубрики — встроенный щит 1-50; Повелитель Големов — создание Голема из профиля бестиария, 8 душ, Лояльность 30; Узы Душ; Психическое Эхо; Сехмет; Возрождён во Прахе; Инфернальные Снаряды; общая Регенерация (X) в начале Хода; чистая часть — `rules/rubric-sorcerer.mjs`),
`dark-apostle.mjs` (Тёмный Апостол: обращение и Правоверный Предвестника Ереси, Тёмное Поклонение, Истинная Молитва, Возложение Рук, Литания Хаоса — метки и временные предметы подчинённым до конца боя, Мученик, Смертный Инструмент — мистический щит в конвейере урона; чистая часть и источник правил `darkApostle` — `rules/dark-apostle.mjs`; записи ГМ-релея harbingerMark/litanyBlessing/layOnHands/martyrSummon — `gm-relay.mjs`),
`master-of-executions.mjs` (Мастер Казней: Туманоходец — запрет в Терминаторской броне и Экзо-Костюме, «не дальше от цели», выход из Захвата; Туманный Прыжок — цель, дальность Unnatural Senses, базовый контакт и Натиск; Спаситель Туманов — обмен местами при телепорте и после перехвата Fanatic через ГМ-релей saviorSwap; Взор Охотника — шёпот с душами в зоне; Помеха Целеустремлённого Охотника — в окнах теста Навыка и Команды Отряда, стартовая Психопатия — `sheets/tabs/disorders.mjs::grantStartingDisorder` с `name`; чистая часть — `rules/master-of-executions.mjs`),
`warpsmith.mjs` (Варп-Кузнец: Железная Клеть — арканивание демона и метка Сломленного, Печать Владычества, Ячейка Позора, Эмпирейная Плеть, Кузница Одного, Загнать, регенерация Закалённых Варпом Лат, выдача Имплантов Механикум; Сломленный проваливает встречные W и проходит Владычество без броска — `apps/ritual-cast.mjs`; запись в чужого актора — ГМ-релей `kind: "warpsmith"`; чистая часть — `rules/warpsmith.mjs`),
`electrovigour.mjs`,
`enjoyment.mjs`, `eternal-warrior.mjs`, `eye-of-challenge.mjs` (Око Вызова),
`free-attack.mjs`, `fully-armed.mjs`, `gangrene.mjs`, `equipped-melee.mjs`,
`irradiated.mjs`, `just-the-light.mjs`, `lord-of-exodites.mjs`, `nurgling-
infestation.mjs`, `pacifism.mjs`, `perfect-host.mjs`, `plague-shepherd.mjs`
(+`apps`), `prisma.mjs` (Призма), `radiation.mjs` (Лучевая болезнь), `recharge.
mjs`, `recoil.mjs`/`recoil-pool.mjs`/`recoil-item-bonuses.mjs` (Отскок,
+`apps/recoil.mjs` UI), `reload.mjs`, `skillful-torture.mjs`, `snapshot.mjs`,
`through-shot.mjs` (Выстрел Насквозь), `tireless-warrior.mjs` (+`apps`),
`touch-of-entropy.mjs`, `turn-state-shield.mjs`, `unseen-beggar.mjs`,
`voice-of-god.mjs`, `vulture.mjs`, `witchs-edge.mjs`, `hallucinogenic.mjs`,
`ogryn-weapon-break.mjs`, `frenzy.mjs` (Ярость — переключатель,
`system.inRage`; лимит повторного входа), `rules/rage.mjs` (числа Ярости по
состоянию `inRage`: +10 WS/S/W, −20 тесты BS/I/F, Раненный Зверь, Холодная
Ярость; Усталость/Оглушение/Мораль — `situational.mjs`, `condition-guards.mjs`,
`morale-test.mjs`, `fear.mjs`; Sahara 3-861e; Модуль Агрессии Скитария — записи
Конструктора на самом импланте: настоящие Таланты Frenzy / Cold Fury / Fire in Blood (последние
два на Good+), Poor.Q −10 к I (характеристика с `when.quality`), возможность
`rage.noBsPenalty` на Best гасит правило `rage.penalty.bs` через `CAPABILITY_OVERRIDES`
(`rules/item-rules.mjs`) и строку «Ярость: −20 BS» окна атаки. Имплант с Талантом «по
Качеству» ведётся живой выдачей — `apps/mechanics.mjs::syncLiveGrants` (установка/извлечение в
Хирургиконе, смена Качества — `onItemQualityChanged` в хуке updateItem, получение предмета);
ворота «установлен»/«Качество» — лист `rules/item-gates.mjs`; Sahara focused-wrath-20-bs п.3;
плюс записи `rage.avoidWithoutLimit` и `rage.exitAutoSuccess` на любом Качестве — Избегания в Ярости без
запрета и автоуспех выхода). **Поведение Ярости** (Sahara focused-wrath-20-bs п.2, решения владельца
27.10.2026): `rules/rage-behavior.mjs` (чистые правила) + `combat/rage-behavior.mjs` (Foundry-обвязка).
Избегания закрыты без траты Реакции — `combat/full-attack-lock.mjs::avoidanceVerdict` (Уклонение,
Парирование, верхом) и `rageAvoidanceRefusal` (Парирование психосилы, Сжатие, Вираж, Шагоход, отмена
Spray); Парирование открывает только Боевой Гнев. Ментальные траты ОД/Реакций (`physical:false`) —
`action-economy.mjs::actionBlockReason`; манифестация — `predicates.mjs::isMentalActionBlocked`
(Холодная Ярость: можно, −10 на психотесты — `rage.mjs::rageRules`). Социальные тесты кроме Запугивания
проваливаются сами — `actor-sheet.mjs::_runTest` → `rageSocialRefusal`; ответчик во встречном тесте — минимальный провал
(`RAGE_AUTOFAIL_SIDE`), сравнение публикуется (`_maybePostOpposedComparison`, NPC-соперник — `_resolveOpposedAuto`). Начало Хода
(`hooks.mjs::updateCombat` → `processRageTurnStart`): тест W+0 на сохранение поддержания (провал —
`dispelAllSustained`; у Холодной Ярости теста нет) и напоминание «двигаться к ближайшему видимому врагу» по токенам сцены (диспозиция,
`isTokenInSight`). Кнопка «Выйти из Ярости» (вкладка «Бой», HUD) — `attemptRageExit`: тест W+0, +10 за Ход
после боя (`rageAfterCombat` ставит `deleteCombat`; Ход вне боя — 6 с `worldTime`), +30 Боевого Гнева по
галочке ГМа, одна попытка в Ход (метка Хода `rageExitTried`), успех снимает Ярость и закрывает
повторный вход (`frenzy.mjs`), провал — метка `rageExitFailed`; переброс Холодной Ярости — кнопка
на карточке (`card-once` `rageExitRerolled`). Принуждения токена нет — только напоминание), `rules/berserker-talents.mjs`
(Натиск Берсерка: +10 к приёму при Натиске, `meleeBaseBonus`), `fully-armed.mjs`. Остальные Таланты Берсерка
(Sahara 3-861e, 07.11.2026): Огонь в Крови — вход в Ярость тумблером листа у владельца Frenzy стоит ОД (2; с Талантом 1; Гвозди
Мясника 0) — `frenzy.mjs::tryEnterRage`; Верхом на Звере — кнопка W+0 в напоминании начала Хода —
`combat/rage-behavior.mjs::rideTheBeast`; Ментальный Гнев — признак `system.mindEffect` у психосилы (62 силы),
манифестация по цели в Ярости даёт кастеру Ступор на 1 Раунд — `rules/mental-rage.mjs`, `combat/mental-rage.mjs`; Безрассудный
Натиск — составная База `recklessCharge` (считается и Натиском, и Полной Атакой) — `rules/melee-base.mjs`
(`baseIsCharge`, `baseIsFullAttack`, `baseFitsList`), везде вместо прямого `=== "charge"`/`"fullatk"`.

- Гасители штрафов окна атаки (sheets/attack/mods.mjs, 26.09.2026):
  дальняя/экстремальная дистанция — `rules/range-penalty-immunity.mjs`
  (Снайпер, Холодные Глаза, оптика при Прицеливании, wdbc-1rno.31);
  видимость — `rules/vision-penalty-immunity.mjs` (Ночное Зрение, Охотничий
  Визор, Термальный/Джинн-Прицел, wdbc-1rno.36); −10 Низкой высоты — Прицел
  на Упреждение/Предсказатель Движения (wdbc-1rno.29); Трудная Цель —
  `rules/hard-target.mjs`, метка `fastMoveThisTurn` (wdbc-1rno.30);
  Антиприцел — capability `attack.antiAim` (wdbc-1rno.24); Состояние
  «Врасплох» в 1-м Раунде ставит +30 само (wdbc-1rno.3.1).
- Безголовый: `rules/headless.mjs` — обзор 120° в facing и «Голова»→«Торс»
  в damage.mjs (wdbc-1rno.20).
- **Таланты «Рукопашные», остаток (Sahara 3-8dc5, решения владельца 26.10.2026)** —
  чистая логика в `rules/melee-talents.mjs`, обвязка по файлам:
  Прикладный Хват (`stockGripActive`: штыку выдаётся хват «1р» в окне атаки и HUD,
  вторичный WS −10 вместо −5 через `gripEffects(..., {secWs})`);
  Странная Техника (отдельный пул `system.reactions.strangeValue`, максимум читается с
  Таланта; `combat/action-economy.mjs` — `spendReaction({strange:true})`: Запрещённый
  Приём/хвост из окна атаки, бонусный «Повалить» крюком/посохом с карточки; мехадендриты —
  вручную кнопкой «−1» на вкладке Боя; миграция `migrations/strange-technique-effect.mjs`
  снимает старый общий ActiveEffect «+1 к reactions.max»);
  Подрезать Сухожилья (`combat/hamstring.mjs`: кнопка на карточке урона, A+0 vs A+0,
  Повален; 5+ Успехов — долг ОД цели тем же флагом, что у Пожирателя Времени, запись
  через ГМ-релей op `apDebt`; «раз в Ход» мерится Раундом);
  Упорство (`combat/tenacity.mjs`: кнопка повтора на карточке единственной одиночной
  атаки; повтор бесплатен — `techniqueOpts.tenacityRepeat`; «не нанесла урона» = нет
  метки Хода `meleeDamageDealtThisTurn`, которую ставит применение урона; если атака
  ПОПАЛА, а урон по карточке ещё не применён — диалог «Урон по этой атаке ещё не
  применён — повторять?», сверка по метке Хода `meleeDamageAppliedMsg` = id карточки);
  Спаситель (`combat/savior.mjs`: кнопка вкладки Боя, замер союзника+врага в контакте по
  токенам, Реакция → Давление против врага);
  Сцепление Клинков (`rules/blade-binding.mjs` + `combat/blade-binding.mjs`: S+0 vs S+0 с
  карточки успешного Парирования не щитом; флаг `bladeBindingOwner` на цепляющем гаснет с
  его Ходом, указатели на противнике; запрет атаки (окно) и Парирования (`defense.mjs`)
  сцепленным оружием; кнопка «Разойтись»);
  Обратный Удар (Приём `MELEE_MANEUVERS.reverseStrike`: вторую атаку профилем посоха с
  Concussive(0) бросает окно, `sheets/attack/dialog.mjs`; оружие категории «Посох» без
  профилей — вторая атака базовым профилем, `reverseStrikeSecondProfileIdx`);
  Жнец (`combat/reaper-chain.mjs`: когда у цели констатирована смерть (`setDeceased`) после
  рукопашного Натиска носителя в том же Раунде — карточка «Жнец» с кнопкой, одна
  дополнительная Атака за убийство (метка жертвы `lastDamageCharge`); клик мерит по сцене — Полудвижение от
  начальной цели цепочки (флаг Хода `reaperInitialTarget`) и дистанцию Натиска за вычетом
  пройденного по `TokenDocument#movementHistory`; затем окно атаки Базой «Натиск» без ОД,
  вне лимита Атак — `techniqueOpts.reaperFollow`, `freeMeleeFlags`);
  Рисовка (`combat/show-off.mjs`: кнопка вкладки Боя, Полудействие, цели по токенам в
  контакте до F.b, один бросок WS общим встречным тестом `combat/opposed-contest.mjs`; победа —
  метка `commandSuppressed` на цели: `commandNodesFor` пуст и не работает Концентрация Огня,
  метку снимает `expireCommandsAtTurnStart` на Ходу Рисующегося или конец боя
  (`rules/command-suppression.mjs`); перевес 5+ Успехов — кнопка свободной базовой атаки,
  `techniqueOpts.showOffFree`, не считается атакой).

## 6. Оружие и его свойства

- Linger с кубиком (Демоническое Дыхание/Артиллерия Одержимого, `Linger (1d5)`):
  рейтинг — строка кубика, длительность зоны бросается один раз при
  размещении в бою и показывается в чате; числовой Linger считается как раньше.

- `module/data/item/weapon.mjs` — схема Оружия; `ammo.mjs` (Боеприпас, правит
  профиль); `weapon-mod.mjs` (Модификация: прицел/глушитель/хват).
- `module/constants/weapon-properties.mjs` (реестр Свойств оружия), `ammo.mjs`,
  `weapon-categories.mjs`.
- `module/combat/weapon-properties.mjs` — движок автоматизации Свойств,
  центральный для атаки/защиты/урона; `weapon-profiles.mjs`, `weapon-mods.mjs`,
  `reload.mjs`.
- Свойства оружия по книге (сверка 10.11.2026, wdbc-x1nz.4): Резонирующее — `rules/resonance.mjs` + Состояние «Резонанс»; Выгорание — `damage.mjs::_applyDeflagrate`; Связывающее — `combat/snare.mjs` (кнопки «вырваться»/«перерезать»); Квад (два d100) — `attack.mjs`; Когнис — `rules/cognis.mjs`; Независимое — `free-shot.mjs::independentShotOfferHtml`; Силовое Поле в обе стороны — `defense.mjs`; Спаренное+Спрей — `defense.mjs::_performSprayCancel`.
- Неосновная рука: `rules/off-hand.mjs` (поле `system.mainHand`; −20 на Парирование и на тесты атаки WS/BS, снимают Амбидекстр и двуручное; Защитное снимает только штраф Парирования). Выбор чувства (Слух и др.) в тесте Внимательности/Восприятия — `ctx.sense`, предикат `testSense`, `awareness-talents.mjs::sensePickerShown`.
- Модификации оружия — какие действуют: `combat/weapon-mods.mjs::getActiveMods`
  (его читают getModEffects, окно атаки, гасители штрафов, бюджет рук).
  Отсекает мод, «бесполезный без» надетого/установленного предмета
  (`system.requiresWorn`, Целеуказатель/Омни-Прицел, wdbc-1rno.38; дисплей,
  ВСТРОЕННЫЙ в броню/маску/имплант, засчитывается меткой «Возможность»
  `device.retinalDisplay` на самом предмете, task-1a59), и все
  прицелы (`modGroup:"sights"`), кроме выбранного в окне атаки — «один прицел
  за атаку», флаг оружия `hudSight` (wdbc-1rno.40). Бонус попадания по режиму
  огня — `effects.rof{Single,Semi,Full}AttackMod` (не путать с
  `rofSemiMod/rofFullMod` — число выстрелов).
- `module/rules/dual-wield.mjs` + `dual-wield-talents.mjs` — два оружия и
  ветка Талантов сверх базового штрафа (сюда же элитный Тирантикос: −10 к
  парной стрельбе, +2d10 второй тяжёлой по цели Размера 2+); `weapon-training.mjs` (Арсенал);
  `improvised-weapon.mjs` (импровизированное/метание).
- Оружие Наследия: `constants/legacy-weapon.mjs`, `rules/legacy-weapon.mjs`,
  `apps/legacy-weapon.mjs` (блок «Наследие» на листе оружия, включая кнопки
  «потратить Очко Бесчестия» Убийцы/Перебора/Душесвязанного/Щита Ненависти).
  Применение конкретных Историй/Мутаций в бою (wdbc-1rno.35, закрыт
  21.09.2026 — 44/45 с механикой) — точечные хуки в `combat/attack.mjs`/
  `sheets/attack/mods.mjs`/`sheets/attack-dialog.mjs`/`combat/defense.mjs`/
  `combat/damage.mjs`/`combat/action-economy.mjs`/`hooks.mjs` (клики карточек,
  очистка на конец боя/смену Раунда), плюс geometry- и карточные хелперы:
  `combat/legacy-weapon-betrayal.mjs` (союзник рядом), `combat/legacy-weapon-
  mutations.mjs` (ближайший неповреждённый враг), `combat/legacy-weapon-
  excess.mjs` (каскад W+0/Порча), `combat/legacy-weapon-killer.mjs` (очистка
  Felling на конец боя), `combat/legacy-weapon-kill-credit.mjs` (Ужасающее/
  Злорадство — реагируют на смерть/трату Судьбы), `combat/legacy-weapon-
  reaper.mjs`/`legacy-weapon-stunning.mjs` (кнопки на карточке урона/
  Уклонения), `combat/legacy-weapon-brave-heart.mjs` + `combat/movement-
  actions.mjs::declareLegacyBraveHeartMove/declareLegacyBraveDisengage`
  (свободное Полудвижение/Выход из Боя), `combat/legacy-weapon-regroup.mjs`
  (отложенный переброс Инициативы на смену Раунда). Прогресс по всей таблице
  (10 Историй + 35 Мутаций) — bd-комментарии тикета `wdbc-1rno.35`.
- Дар «Рука-Пушка»: `rules/gun-arm.mjs`, `apps/gun-arm.mjs`, `migrations/
  gun-arm-source.mjs`. «Рука Смерти»: `rules/hand-of-death.mjs` + `apps`.
  «Выстрел не тратит патрон»: `rules/ammo-free.mjs`.
- `migrations/weapon-grips.mjs` — разовое заполнение Хватов/Профилей из текста.
- «Свойство атаки» Конструктора (`kind:"attackProp"`, wdbc-rmrm9) — предмет
  выдаёт Особое Свойство Оружия атакам владельца области unarmed/melee/
  ranged/attack: `rules/item-rules.mjs` → эффект `grantWeaponProp`
  (`rules/resolve-test.mjs::weaponPropsFromRules`, рейтинги-формулы строкой),
  область `weapon:unarmed` = интегральные атаки (`ctx.unarmed`, ставит
  `sheets/attack-dialog.mjs`). Первый пользователь — Электродуга (Arc + Shocking
  безоружным). Урон Дуги с бонусом характеристики («2d10+T.b») подставляет
  `hooks.mjs` (.wh-arc-btn) по характеристикам стрелка.

## 7. Броня, щиты, защитные поля

- `module/data/item/armor.mjs` — схема Брони (AP по 6 зонам); `armor-mod.mjs`
  — Модификация/Система силовой брони; `forcefield.mjs` — Защитное поле
  (рефрактор/конверсионное/купол).
- `module/combat/armor-mods.mjs`, `armor-properties.mjs` (движок Свойств
  брони), `hand-shield.mjs` (Ручные щиты), `shield.mjs` (Силовые щиты).
- `module/rules/armour-penalty.mjs` (штраф выключенной силовой брони),
  `ablative-ap.mjs`, `void-air.mjs` (запас воздуха герметичной брони),
  `cover-locations.mjs` (Укрытие по зонам тела).
- Слои брони по локации (`absorption.layers`, `rules/character/armour.mjs`):
  Мягкая/Проводящая и др. обнуляют AP только своего предмета (wdbc-x1nz.2.81);
  I(Cr) по голове — ⌈AP/2⌉ и Concussive(−1) (.80). Свойства брони — список строк
  (`data/string-list.mjs`, миграция `migrations/string-list-restore.mjs`).
- Разрушение Укрытий: `combat/damage.mjs` + `combat/cover.mjs::coverRegionForShot` —
  зона Укрытия сцены даёт AP стрельбе по линии огня и изнашивается, «пробивает» =
  урон прошёл сквозь; Тирантикос — 1d10.
- Истории комплекта силовой брони: `data/item/armour-history-entry.mjs`,
  `constants/power-armour-lore.mjs`, `apps/armour-history.mjs` +
  `armour-history-trance.mjs`.
- Перегрузка щита: `combat/damage.mjs::_applyShieldOverload` — общий примитив,
  не только «выключился, нужен ремонт»: `overloadDamageFormula`/
  `overloadFatigueFormula` (доп. непоглощ. урон/Усталость НОСИТЕЛЮ, Морозное
  Сердце) и `overloadRetaliateFormula`/`overloadRetaliatePen` (wdbc-1rno.2,
  16.09.2026 — бьёт формулой в АТАКУЮЩЕГО обычным конвейером урона,
  Archeotech Refractor «Перегрузка»; `isRetaliation` обрывает цепь).
- Режимы поля друкхарийской брони (Психокостяной Костюм, Призрачная Броня;
  `constants/drukhari-armor-fields.mjs`, wdbc-j8cn): Защитное поле —
  встроенный forcefield-щит `combat/armor-field-shield.mjs` (живёт, пока броня
  надета и режим включён); Амортизирующее — Flak и Protective в
  `rules/character/armour.mjs`; Подавляющее — правило
  `core.drukhariFieldPsyMod` (штраф чужим психотестам) и Blunted.
- Blunted / Затупленный (Черта или поле брони): `rules/blunted.mjs` — строка
  «пройдите Psyniscience −10×X» на карточке манифестации (wdbc-j8cn).
- Горжет (wdbc-x1nz.4): Избирательная атака в «Сочленение/Шею» владельца
  Горжета — доп. −20 (строка в `sheets/attack-dialog.mjs`) и АР торса вместо
  головы при попадании, если оно выше (`combat/damage.mjs`, подмена источника
  `baseArmorAP`/`wornAP`/`layers`, сама локация/пробитие остаются «головой»).
- Cloak/Плащ: `combat/damage.mjs::cloakKeepsProtecting` — AP не обнуляется во
  фронтальной дуге, если защищающийся Лежит или в Защитной Стойке; Укрытие и
  «держит плащ рукой» остаются ручным решением ГМа.
- Скрытые Сочленения (wdbc-x1nz.4, `combat/armor-properties.mjs::
  hasHiddenJoints`, `combat/hidden-joints.mjs`): Мягкая+Жёсткая броня на одной
  локации — доп. −10 на Избирательную в сочленение, кнопка Common Lore(War)+0
  на карточке атаки снимает штраф постфактум; АР мягкой может использоваться
  вместо АР сочленений (по слоям `layers[].nullers.isSoft`, не по слитому
  `pf.noJointReduction` — тот не отличал «вся локация мягкая» от «мягкая+
  жёсткая»). Приближённая автоматизация — порядок надевания не отслеживается.
- Силовая Броня, доп. механики (wdbc-x1nz.4): Размер персонажа →1 и штраф −10
  на тонкие манипуляции пальцами, пока надета включённая силовая броня (кроме
  Чёрного Панциря Космодесантников) — `rules/predicates.mjs::
  wearsActivePowerArmour`/`wearsPowerArmourWithoutBlackCarapace`,
  `rules/character/movement.mjs`, правило `core.powerArmourFineManipulation`.
  Батарея на 24ч + время надевания/снятия — `rules/power-armour-battery.mjs`
  (по образцу `void-air.mjs`), кнопки на листе предмета (`item-sheet.mjs`,
  `templates/item/parts/armor.hbs`).

## 8. Пространственные механизмы: Шаблоны, Ауры, Зоны

Полное описание уже в [AGENTS.md](../AGENTS.md#шаблоны-и-ауры--два-разных-пространственных-механизма).
Дополнительно не разобрано там:
- `module/regions/cover.mjs`, `difficult-terrain.mjs` — Region Behavior
  Укрытия и Трудного Ландшафта (ГМ ставит вручную).
- `module/regions/graviton-zone.mjs` — свойство «Гравитонное» (уменьшающийся
  Blast).
- `module/regions/vortex-zone.mjs` — Vortex of Doom/Вихрь Рока (психосила,
  wdbc-ufns, 14.09.2026): персистентная Region-зона с раундовым тестом
  поддержания КОНТРОЛЁРА (W+5×тPR−5×Х на начале его Хода, тот же триггер, что
  и у Гравитонного/Linger — `processVortexTurnStart` из `updateCombat`),
  приглашением других псайкеров с Mind Over Matter в радиусе Х×10м
  вмешаться Реакцией и ПЕРЕХВАТИТЬ контроль (попарное состязание «текущий
  чемпион vs новый реагирующий», тай-брейк Успехи→тPR→W — не N-сторонний
  одновременный турнир, тот же принцип упрощения асинхронного чата, что у
  ЛЮБОГО делегированного теста проекта, `rules/delegate-test.mjs`),
  победитель тратит Успехи на ±1 Х или сдвиг зоны на 1м (`wh-vortex-spend-btn`),
  провал — случайный дрейф Х (1d10−6) и позиции. Первый прецедент в проекте
  «несколько кандидатов в радиусе МОГУТ вмешаться, победитель определяется
  состязанием» — если появится вторая такая сила, этот файл и есть образец.
- `module/regions/runic-weave-zone.mjs` — Руническая Вязь как Region-документ
  (носитель — стена/помещение, не предмет на акторе).
- `module/regions/scene-live-recalc.mjs` — общий регистратор «живой пересчёт
  по сцене», на нём держатся Ауры и Рунические Вязи.
- `module/rules/facing.mjs` + `combat/facing.mjs` — геометрия направления
  (Cloak, арки техники/корабля); `rules/vision-target.mjs` (кто меня видит,
  без стен/LoS); `rules/aoe-target.mjs` (разовая выборка токенов в радиусе).
  `combat/facing.mjs::isOutsideDefenderView` (wdbc-1rno.3) — «Скрытная
  Атака» (стр. 32): атакующий вне сектора обзора защищающегося на момент
  атаки → `wp.unseen=true` (`combat/attack.mjs`), снимок, не слежение за
  всем Ходом; дефолт `sight.angle=210°` всем новым акторам ставит хук
  `preCreateActor` в том же файле. Исключение — `rules/janus.mjs`
  (носитель Janus не подхватывает Незримое этим путём вовсе). Пассивная
  половина Взора Неизбежности (Дар Нургла, `rules/gaze-of-inevitability.mjs`)
  — отдельный крюк в `combat/defense.mjs` (Уклонение/Парирование
  Комбинированный с W−10, если защищающийся видит глаза атакующего-
  носителя; провал снимает все Реакции), не через этот facing-примитив.
  `warhammer-dbc.mjs::disableFixedFacingAutoRotate` (хук `preMoveToken`) —
  гасит автоповорот ядра Foundry v13 (`core.tokenAutoRotate`) для акторов
  ship/vehicle: у них `rotation` токена — источник арок орудий/щитов
  (`isWithinMountArc`), а не просто визуальный разворот, и не должен молча
  съезжать от обычного перетаскивания токена по карте.
- `module/rules/tactical-map.mjs` + `combat/tactical-map.mjs` — Тактическая
  карта (wdbc-8k0i, стр. 31): размер Базы (2×2/3×3, null = Размер 2+, «на
  откуп ГМу»), дистанции от края/от центра Базы, вид контакта none/base/deep,
  дефолт диагонали мира (`applyBookDiagonalDefaultOnce`, wdbc-x1nz.2.23).
  `isBaseTrackedActor` — кто вообще участвует (личный масштаб + Шагоход,
  wdbc-x1nz.2.21). `combat/free-attack.mjs` — Свободная Атака при разрыве
  контакта, гасится `disengageActive`/`deepContactCarry` (переноска раненого/
  пленного, wdbc-x1nz.2.19). `combat/squeeze.mjs` + `rules/squeeze.mjs` —
  напоминание о тесноте при протискивании через дверь уже половины Базы
  (wdbc-x1nz.2.24, только формальные Двери Foundry).

## 9. Состояния, Усталость, Страх, Здравомыслие

- `module/constants/conditions.mjs` — единый реестр книжных Состояний.
- `module/rules/condition-duration.mjs` (срок поверх Duration ActiveEffect),
  `condition-guards.mjs` (иммунитет/смягчение от Конструктора),
  `condition-mirrors.mjs` (игровые метки, отображаемые как Состояния),
  `turn-flags.mjs` (флаги «до начала следующего своего Хода»),
  `fatigue-grace.mjs` (порог Усталости).
- `combat/rapid-reaction.mjs` + `rules/rapid-reaction.mjs` (wdbc-1rno.3) —
  реакция на `conditions.surprised` (стр. 12, начало боя): карточка-
  приглашение в начале Хода носителя таланта, тест A+0 отменяет 0 ОД/0
  Реакций этого Хода (повторный `action-economy.mjs::resetActionEconomy`,
  уже без снятого флага). НЕ про per-attack галочку «Цель Врасплох» (стр.
  32) — то отдельное правило, см. `attack.mjs::targetSurprised`
  (п. 5, конвейер атаки).
- Конструктор kind:"condition" — пять режимов (не четыре книжных, wdbc-tqfj):
  apply/remove (разовые, момент получения предмета), immunity/mitigate (живые,
  condition-guards.mjs/item-rules.mjs), и **onTargetFail** (живой, новый,
  14.09.2026) — «наложить Состояние ЦЕЛИ делегированного теста Сопротивления
  психосилы при провале» (Choir of Poxes). Читает `rules/on-target-fail.mjs`
  из ЕДИНОЙ точки финализации ЛЮБОГО делегированного теста Навыка/
  Характеристики (`actor-sheet.mjs::_runTest`) по новому полю payload
  `onFailItemUuid` — кладёт ТОЛЬКО psychic.mjs при запросе теста
  Сопротивления, gate строгий (обычный делегированный тест это поле не несёт).
- Сроки Состояний в Раундах — `expiry: "turnEnd"`: кончаются в конце Хода
  наложившего, снимаются `onConditionEffectExpired` после отметки ядра
  (wdbc-x1nz.2.84; `rules/condition-duration.mjs`, `condition-ticks.mjs::sweepApplierTurnEnd`).
- `module/combat/condition-effects.mjs`, `condition-ticks.mjs` (тик по Ходам —
  Кровотечение/Горение). Горение несёт три завязанных на предметы живых
  проверки — все читают Механику НАПРЯМУЮ с предмета, ничего не пишут при
  получении (`combat/damage.mjs`): `kind:"shieldVsCondition"` (щит можно
  бросить против тика, гасит Состояние целиком, wdbc-5knb),
  `kind:"shieldArmorGate"` (щит не рассматривается без надетой брони,
  wdbc-giae), `kind:"burningGrace"` (armorMod ИЛИ forcefield — Cooler/
  Охладитель, Frozen Heart/Морозное Сердце: при уроне поджигания ≤10 даёт
  1d5 Ходов без эффектов Горения, автоматика без кнопки, `ensureBurningGrace`
  — wdbc-3pv5). Урон поджигания хранит `system.conditions.burningSourceDamage`
  (выставляется в момент наложения — Flame-свойство/крит-таблица).
- Потеря Конечностей (стр. 30-31, wdbc-1rno.6) — `lostHands/lostArms/lostFeet/
  lostLegs/lostEyes` в `constants/conditions.mjs` (counter:"count"), уже
  влияют на Экономику Рук (`rules/hands.mjs::maxHands`), Движение/Уклонение
  (`rules/character/movement.mjs`, `combat/defense.mjs`), BS и угол Караула
  (`sheets/attack/mods.mjs`, `rules/overwatch.mjs::overwatchMaxArc`), Ослепление
  при потере обоих глаз (`rules/predicates.mjs`). Автоналожение из
  Критических Эффектов и «Цель теряет руку/ногу» — `combat/crit-effect-
  parser.mjs`. Отложенная проверка Гангрены обрубка (T.b дней, 1d10 1-8 —
  80%) — `rules/limb-loss.mjs` (чистая логика) + `combat/limb-loss.mjs`
  (розыгрыш по тому же `updateWorldTime`, что двигает виджет Календаря).
  Лечение — три режима диалога `sheets/tabs/healing.mjs`: Ампутация,
  Пришивание, «Обработка обрубка»; Бионика восстанавливает lostX при выборе
  части тела. Мутация Loss of Limb/Потеря Конечности — НЕ реализована,
  вынесена в wdbc-1rno.6.1 (гейт Best.Q сравнением субмутации, субтаблица
  «Пальцы» — открытые решения).
  С wdbc-x1nz.2.100 потеря хранится ПО СТОРОНАМ: `system.lostLimbs.{right,left}
  {Hand,Arm,Foot,Leg,Eye} = {lost, gangreneAt}`; `lostX`/`lostXCount` —
  производные (`rules/character.mjs` ← `rules/limb-loss.mjs::
  derivedLimbLossConditions`). Писать — только через `rules/limb-loss.mjs`
  (`lostSideFields`/`lostCountFields`) или единую точку `sheets/tabs/
  conditions.mjs`; таймер Гангрены — у каждой стороны свой. Бюджет рук —
  по сторонам (`rules/hands.mjs::armSideState`). «Выронить» —
  `combat/limb-loss.mjs::dropFromHand` (по `heldHand`, без траты ОД): при
  потере кисти/руки, бесполезной руке, кнопкой «Выронить» под крит-строкой.
  Мутация Loss of Limb (wdbc-1rno.6.1) — `combat/limb-loss.mjs::
  syncLossOfLimbMutation` по хукам create/update/deleteItem: строка
  субмутации → сторона с пометкой `mutation` (без Кровотечения/Гангрены);
  «Пальцы» — `lostLimbs.{right,left}Fingers`, −10 к атаке оружием в этой руке
  (`sheets/attack/mods.mjs::fingersPenalty`); бионика восстанавливает такую
  сторону только при Best.Q импланте (`healing.mjs::resolveBionicTest`,
  качество и сторона — из импланта, поставленного в Хирургеоне).
- Бесполезные Конечности (wdbc-x1nz.2.99) — `system.uselessLimbs.{rightArm,
  leftArm,rightLeg,leftLeg}` (по каждой конечности: стадия лечения, Раунды,
  часы, попытки, Гангрена), чистая логика — `rules/useless-limbs.mjs`. Теги
  «Бесполезная рука/нога» — зеркала (`rules/condition-mirrors.mjs`, источник
  kind:"fn"). Считаются как потерянные в `rules/hands.mjs`, `rules/character/
  movement.mjs`, `combat/defense.mjs`, `combat/movement-actions.mjs`,
  `rules/library/conditions.mjs`. Кнопка из крит-строки — `combat/crit-effect-
  parser.mjs` (сторона — по месту попадания), Раунды — `combat/condition-
  ticks.mjs`, 2×T.b ч / лубок / Гангрена — `combat/condition-clock.mjs`,
  «Зафиксировать» и Мясник — `sheets/tabs/healing.mjs`.
- Сверка раздела «Статусы» с книгой (wdbc-x1nz.2.87–.97, 23.09.2026):
  - `combat/condition-clock.mjs` — часы Состояний по игровому времени
    (`updateWorldTime`, список `CONDITION_CLOCK_HANDLERS`): пробуждение из
    обморока от Усталости, урон Гангрены раз в T.b×2 ч, −1 Обескровливания в
    час, Удушье «в покое» по минутам.
  - `combat/condition-death.mjs::killByCondition` — смерть от Состояния
    (Кровотечение/Удушье/Гангрена/T до 0): флаг deceased + «Повержен» + defeated,
    причина — flags.deathCause; под Божественной Защитой не убивает.
  - Единый путь смены Усталости — `sheets/tabs/conditions.mjs::
    setFatigue/fatigueChangeFields` (порог T.b+W.b, Саркофаг, пробуждение);
    действующее значение с +1 Гангрены — `system.fatigue.effective`.
  - Запрет действий Состояниями в любой момент Раунда и метка «Физическое»
    (Беспомощный) — `combat/action-economy.mjs::actionBlockReason`.
  - Остановка Кровотечения и операция от Гангрены — режимы диалога Лечения;
    тушение Горения — `combat/extinguish.mjs` (кнопка на вкладке БОЙ).
  - Ослепление и его снятие сонаром — `rules/blindness.mjs`; атаки по
    Ослеплённому Незримые (`combat/attack.mjs`).
- `module/apps/token-conditions.mjs` — синхронизация с Token HUD.
- `module/sheets/tabs/conditions.mjs` — вкладка Состояния/Усталость.
- `module/constants/fear-tables.mjs` — Страх/Шок/Ментальная Травма/Расстройства.
  Строки Шока несут `effect` — что строка делает сама.
- Страх и Шок (стр. 53): `combat/fear.mjs` — тест Страха (автоуспех по Inf/
  своему Страху только у Важных; «один тест против рейтинга до конца сцены» —
  флаг `fearFacedRating`, сброс «Новой сценой»), `applyShockRow`/`revertShock`
  (строка Шока и её откат при перебросе Демона/«Вере в прошлое»), первый Ход
  Шока, сердечный приступ. `rules/shock.mjs` — чтение: штраф в
  `rules/situational.mjs`, запрет действовать и 1 ОД в `combat/action-
  economy.mjs`. Машины без воли — возможность `fear.machineMind` (Int вместо
  W; стоит на Черте Сервочереп). Диалог подставляет Inf, рейтинг и «Демон» с
  выделенного источника (`sheets/tabs/disorders.mjs::fearDialogDefaults`).
  Все пути «игнорировать Страх» (память сцены, автоуспех по Inf/своему
  Страху, Стальное Сердце) и их отмена «нельзя игнорировать» (Затронутый
  Варпом 1, свойство теста `unignorable`) — одно место, `rules/fear-ignore.mjs`.
  Шок без теста Страха — Инфернальная Воля (4+ Провала теста Навыка):
  `combat/fear.mjs::rollInfernalWillShock`, снижение на Cor —
  `rules/infernal-will.mjs`.
- Здравомыслие пилота Дредноута: `rules/dreadnought.mjs`, `sheets/tabs/
  dreadnought-panel.mjs`.
- Расстройства/Травмы: `data/item/mental-disorder.mjs`, `mental-trauma.mjs`,
  `sheets/tabs/disorders.mjs`. Тяжесть расстройства (−5…+5, тесты −5×Тяжесть,
  свой нижний предел неизлечимого `severityMin`, флажок `incurable`) —
  `rules/disorder-severity.mjs`, кнопки ± на карточке во вкладке Эффекты;
  стартовое расстройство от источника (Беглый Псайкер: неизлечимо, не ниже −2)
  — `sheets/tabs/disorders.mjs::grantStartingDisorder`, зовётся записью «Код»
  Конструктора Архетипа.

## 10. Расы, Субрасы, Легионы, Пути, Архетипы, Элитные архетипы

- `module/constants/races.mjs`, `rules/race.mjs` (истинная раса с учётом
  Прошлого), `apps/races.mjs` (применение расы), `apps/race-library.mjs` +
  `sheets/race-picker.mjs`.
- `data/item/race.mjs`, `subrace.mjs` (parentKey, charRollAdvantage,
  removesTraits, tierCosts — уровни покупки, bannedArchetypes, mutationsAsAstartes).
- Субрасы Людей (сверка главы I, 26.09.2026): цена субрасы списывается со
  стартового опыта на Этапе 4 Мастера (`constants/start-levels.mjs`
  subraceCost/xpShort, `race-library.mjs::subraceCostAt`); уровень —
  `system.subraceTier`, в формулах Механики `subtier` (Затупленный 1–4);
  максимум Бесчестия Хаосита Inf.b ± `system.infamyMaxMod` (poolMax с целью
  «infamy», `apps/infamy-points.mjs::infamyMaxWithMod`; «+1 к максимуму
  Судьбы» Эльданара, Избранного Судьбой и Предсказания «Не спрашивай почему
  ты служишь» — ПАРА записей poolMax, «fate» + «infamy»: fate.max читает
  только не-Хаосит, infamyMaxMod — только Хаосит, условие «Когда» не нужно);
  закрытые Архетипы
  (`apps/archetypes.mjs::archetypesForRace`); выбор мутации из списка
  (`equipChoiceIds`, фильтр `ids`) и строки субмутации
  (`apps/submutations.mjs::chooseSubmutation`); дружественная одна
  специализация Группы — `спец:группа:специализация` в
  `rules/aptitude-overrides.mjs`.
- Ауры Парии и Дискорданта: `rules/null-zones.mjs` (+ `rules/library/
  null-zones.mjs`) — аура W.b×3 м выдаёт Черту-метку «В Пустоте Парии» /
  «В Поле Дискорданта»; класс техники оружия/имплантов — `system.techClass`
  (electric/mechanical/none), гашение мутаций/имплантов —
  `apps/mechanics.mjs::syncNullZoneSuppression` (флаг `nullSuppressed`).
- «Избегает атак Орды как одиночная цель» (Быстрые и Мёртвые, Серый
  Человек) — `rules/horde-single-target.mjs`.
- Черты Сквата (сверка главы I, 28.09.2026) — `rules/squat-traits.mjs`
  (читатели возможностей) + `rules/library/squat.mjs` (галочки Умелых Рук
  +15/+15, отдаёт источник «core»): Расклин +30 (`combat/clear-jam.mjs`),
  Преимущество на сопротивление Toxic (`hooks.mjs`), лестница Сна «без сна
  до 3 суток» (`constants/vitals.mjs`, ctx.sleepGraceDays), пороги Мутации
  Астартес (`mutations.asAstartes`), Бег ≤ Натиска и тест Трудного Ландшафта
  по Awareness (`rules/character/movement.mjs`, `combat/movement-terrain.mjs`).
- Репликант (сверка главы I): арифметика Черт — `rules/replicant.mjs`,
  обвязка — `combat/replicant.mjs`, Предел Крит. Провала тестов I —
  `rules/library/replicant.mjs`. Алхимическое Чудовище — длительность ×2 в
  `sheets/tabs/drugs.mjs::applyDrug`, обязательный переброс успеха против
  яда (`hooks.mjs`, Toxic) и Зависимости (`rollAddictionTest`); Стойкий —
  порог Усталости «unt» (рейтинг Unnatural T, `rules/fatigue-grace.mjs`) +
  `healing.astartes`; Амбал — `weapons.legion`; Гипно-Шрамы — Ступор в
  `rules/kind-outcome.mjs`; Крючок Сывороток — часы `serumHook` в
  `combat/condition-clock.mjs`, источник правил `serumHook` (блок
  восстановления S/T), предмет «Сыворотка Репликанта» (флаг
  `replicantSerum`); Генетическое Угасание — `combat/char-damage.mjs::
  applyCharDamage`; Срок Годности — блок «СРОК ГОДНОСТИ» вкладки ТЕЛО.
- Талант «любые N» в записи Конструктора — выбор специализаций из перечня
  Таланта библиотеки (`rules/talent-spec-choice.mjs`,
  `apps/mechanics.mjs::resolveTalentSpecChoice`).
- Йигори (сверка главы I, 28.09.2026): Новые Люди — `rules/new-men.mjs`
  (возможности на Черте: `immunity.disease` — болезнь не ложится, хук
  preCreateItem; `newMen.drugs` — `sheets/tabs/drugs.mjs`; `newMen.bleeding` —
  d20 и T+0 в `combat/condition-ticks.mjs`; `newMen.sleep` — сдвиг порогов Сна
  `constants/vitals.mjs`; `newMen.surgery`/`newMen.regeneration` —
  `sheets/tabs/healing.mjs`); Охотники на Ангелов — `rules/library/yigori.mjs`
  (предикат `targetIsAstartes`); Сознание Стаи — стая (`node.pack`) в
  `combat/command-state.mjs::packOf` + `rules/command-effects.mjs::
  effectivePresence`; Феромонные Железы — записи testMod на Черте.
- Ратлинг (сверка главы I, 28.09.2026): Коротышка — `rules/runt.mjs`
  (−4 к производному максимуму Ран `system.wounds.effectiveMax` + строка
  «С учётом Черт» в блоке РАНЫ; винтовке без Compact — свойство longRifle
  через `combat/weapon-mods.mjs::getModEffects`; без хвата «1р» у двуручного
  стрелкового — `rules/hands.mjs` и `sheets/attack-dialog.mjs`). Босоногий —
  условие «босиком» `when.predicates.wearsFootwear:false`
  (`rules/predicates.mjs::wearsFootwear`: броня с AP на ногах или Маг-Сапоги)
  и область теста `terrain` (тест Трудного Ландшафта,
  `combat/movement-terrain.mjs`, теперь с перебросом).
- Черты Наги (сверка главы I): `rules/naga-traits.mjs` (числа) +
  `apps/naga-traits.mjs` (обвязка) + `rules/library/naga.mjs`. Возможности
  по правилу, не по расе: `poison.immune` (Toxic — hooks.mjs, яды-препараты —
  drugs.mjs), `drugs.afterEffectAddictionImmune`, `healing.extraWoundDaily`
  (часы Календаря), `bleeding.selfStanchTurnStart` (condition-ticks.mjs),
  `bite.venomD10`, `grapple.constrictorTail` (хвост — «пара рук», флаг
  `grappleTail`, hands.mjs), `patronage.lockedSlaanesh`,
  `infamy.darkPrinceMilestones`, `command.cannotReceive`
  (command-state.mjs::refusesCommand); цель Ненависти «Мутант-змея»
  (`TARGET_FEATURES.snakeMutation`), условие `targetSerpentine`.
- Сплайс (сверка главы I, 28.09.2026): 18 адаптаций — Черты папки
  `packs-src/traits/Трейты_рас/Адаптации_Сплайса/` с меткой
  `flags.warhammer-dbc.spliceAdaptation`; выбор — МЕХАНИКА расы
  (`equipChoiceIds` + `equipBudgetMin` — «до N» в `rules/pick-budget.mjs`);
  всё сверх трёх — дополнительные: −5% «Ловит на Лету» и надбавка
  Нестабильного Генома к урону в Характеристики — `rules/splice-adaptations.
  mjs` (читают `rules/character.mjs` и `combat/char-damage.mjs`).
- `module/constants/legions.mjs` — Легионы Космодесанта (Геносемя/Культура/
  Проклятье); `rules/legion-fit.mjs`, `legion-upgrade.mjs`.
- Пути Азуриан: `constants/aeldari-paths.mjs`, `rules/library/paths.mjs`,
  `sheets/tabs/paths.mjs`, `apps/subrace-choice.mjs` (выбор «по игроку» у
  Африэль/Эльданар). Книжная фраза Таланта «Мастер на Пути X» уже проверяется
  готовой формальной системой, не нужно искать отдельный механизм (wdbc-318b):
  `AZURIANE_PATHS` хранит путь по ключу (например `bonesinger`) с градациями
  novice/next/master/lost, актёр хранит `system.paths: [{key, grade}]` —
  проверка `paths.some(p => p.key === X && p.grade === "master")`.
- Происхождения Аэльдари (Миры-Корабли/Корсары): `constants/aeldari-origins.
  mjs`.
- `module/constants/archetypes.mjs`, `data/item/archetype.mjs`, `apps/
  archetypes.mjs` — Архетипы Мастера создания.
- Черты Архетипов Людей (сверка 28.09.2026): «провал → Очко Бесчестия →
  Успех на 1 Успех» — реестр `rules/infamy-fail-success.mjs` (кнопка в
  карточке теста, `apps/infamy-fail-success.mjs`; Змеиный Язык, Выживальщик); «игнорирует требования по Inf для
  Миньонов-X» — возможность `minion.ignoreInfamy.<группа>` →
  `rules/minion-build.mjs::talentRequirements`; Ведун Тьмы (I↔W в ритуалах) —
  `rules/dark-seer.mjs`; Искусный (+1 Успех на выбранной Характеристике) —
  `rules/adroit.mjs` + диалог выбора `apps/adroit.mjs`; Забирай Всё —
  `TAKE_EVERYTHING_FLAG` в `constants/rig.mjs`.
- «N Характеристик дружественны» у Благородного — `apps/subrace-choice.mjs`
  (`ARCHETYPE_APTITUDE_CHOICES`); Импланты Механикум — области теста
  `noosphere`/`coilCharge`, Катушка Потенции — `rules/potentia-coil.mjs`.
- Элитные архетипы: `constants/elite-archetypes.mjs`, `data/item/
  elite-archetype.mjs`, `rules/elite-requirements.mjs`, `apps/elite-buy.mjs` +
  `elite-req-builder.mjs`, `sheets/elite-picker.mjs`. Предначертанный Путь
  (Черта Нумена: избранный −1000, всегда базовая цена, не удорожает прочие;
  выбор ☆ в пикере, метка `flags.warhammer-dbc.fatedPath`) —
  `rules/fated-path.mjs`, возможность `trait.fatedPath`.
- Порча «+Nd5 Cor» Архетипа (Ведьма +3d5, Беглый Псайкер +2d5) — запись
  kind:"corruption" его Конструктора (бросок в чат при выборе, откат при
  смене Архетипа через `poolApplied`). ИЛИ-выбор Конструктора не предлагает
  ветки, чьё «Когда» не выполнено (`apps/mechanics.mjs::orChoiceEntries`) —
  так Нумену видны Дары только своего Бога.
- Расовые библиотеки правил: `rules/library/{aeldari,astartes,ogryn,replicant,core}.mjs`;
  `rules/ogryn-fit.mjs` (аналог legion-fit для Огринов).
- Огрин (сверка главы I, 28.09.2026): «Физиология Громилы» — возможности
  `brutePhysiology.*` на самой Черте (их получает и Миньон «Огрин»):
  пассивное восстановление Ран по Календарю и Раундам (`rules/ogryn-regen.mjs`,
  `combat/ogryn-regen.mjs`), не умирает от Кровотечения и снимает Оглушение в
  конце Хода (`combat/condition-ticks.mjs`), иммунитет к Обескровливанию —
  запись «Состояние». BONE-Head — `OGRYN_TRAIT_RULES` (источник «core», отбор
  по Черте): потолок 1 Успех на тестах I (эффект `successDegMax`), автопровал
  I в поле Haywire 3+ (предикат `haywireFieldMin`), Ступор при 7+
  (`combat/bone-head.mjs`: попадание Haywire, аура Дискорданта).
- Покупка Элитного архетипа (сверка Главы 3, 03.11.2026): `apps/elite-buy.mjs::
  buyEliteArchetype` (цена `eliteCostFor`: у Облитератора `costNonAstartes`
  5500 для не-Космодесантника), пикер `sheets/elite-picker.mjs::
  eliteRaceMatch` — метка «Человек» = любая раса кроме Космодесантника,
  эльдар (в т. ч. полуэльдар) и сслитов. Конструктор архетипа выдаёт только
  «Преимущества» (Характеристики, Порча, стартовые Таланты, снаряжение, Черты,
  замок Покровительства `patron.locked.<бог>` — `rules/patron-lock.mjs`);
  ДОПОЛНИТЕЛЬНЫЕ Таланты и Стадии Пакта на лист не выдаются — покупаются за
  опыт (охранный тест `test/data/elite-archetype-no-free-talents.test.mjs`),
  цена Стадий Пакта 750/1000/1000/1500/2000 — `FIXED_TALENT_COST` в
  `constants/advancement.mjs`. Выбор «WS или BS», «W или F» (Чемпион-
  терминатор, Ветеран Долгой Войны) — ИЛИ-группы Конструктора.
  Рейтинги в записях Конструктора — формулы `rules/mech-formula.mjs`
  («ceil(cor/2)», «ag*2»), не книжный текст (охранный тест
  `test/data/elite-archetype-mechanics.test.mjs`).

## 11. Происхождения и Предсказания

- `constants/homeworlds.mjs`, `data/item/homeworld.mjs`, `apps/homeworlds.mjs`.
- `constants/divinations.mjs`, `data/item/divination.mjs`, `apps/
  divinations.mjs`.
- `rules/library/homeworlds.mjs` — машинная часть (Мир-храм/Мир Смерти/
  Промышленный мир).
- `apps/origin-shared.mjs` — общий диалог выборов/выдачи/отката для обоих;
  `withOriginLock(actor, tag, fn)` — очередь (не запрет) на actor+tag для
  ЛЮБОГО «clear носитель, потом grant новый» апплая (applyHomeworld(Picks),
  applyDivination(Picks), races.mjs::applyLegion) — без неё параллельный/
  повторный вызов (напр. character-wizard.mjs раньше звал `.then(...)` без
  `await`) читает «носителя ещё нет» дважды и создаёт два, задваивая бонусы
  (видно только на вкладке ЭФФЕКТЫ, не на самом листе — там дропдаун/`.find()`
  показывает только первый) — wdbc-gbpe, 14.09.2026. `clearGrantedBy` там же
  подчищает «осиротевших» дублей-носителей (только для homeworld/divination —
  их носитель НЕ самотегируется `originGrant`, в отличие от race/subrace/
  archetype, которых granted-фильтр уже ловит по тегу без доп. логики).
  Разовая миграция уже существующих дублей — `migrations/duplicate-origin-
  cleanup.mjs`, `game.warhammerDBC.migrateDuplicateOrigins()`.
- Подключаются флагами `homeworlds`/`divinations` в `constants/features.mjs`
  (см. §26).

## 12. Мутации, Дары Богов, Порча

- `constants/mutations.mjs`, `data/item/mutation.mjs`, `rules/submutations.
  mjs` + `apps/submutations.mjs` (таблица субмутаций из текста мутации).
- `constants/chaos-patron.mjs` — палитра листа по Богу.
- Именные Мутации/Дары (каждая — своя мини-механика): `addiction.mjs`
  (+`apps`), `cancerous-healing.mjs` (+`apps`), `compression.mjs`,
  `flayed.mjs` (+`apps`), `hyper-growth.mjs` (+`apps`), `icon-of-blasphemy.mjs`
  (+`apps`), `illusion-detection.mjs` (+`apps/illusion-of-normality.mjs`),
  `library/synesthesia.mjs`, `tentacle-hand-form.mjs` (+`apps`),
  `vampiric-dependency.mjs` (+`apps`), `warp-eater.mjs`, `fleshmetal-regen.mjs`
  (Облитератор), `breath-of-life.mjs` (+`apps`, Дар Нургла), `perfect-host.
  mjs`, `unseen-beggar.mjs` (см. также §5 — многие мутации срабатывают в бою).
- Лик Бога (Countenance of Khorne/Nurgle/Slaanesh/Tzeentch) — общий
  переиспользуемый механизм на все 4 Дарителя: `rules/countenance-of-
  gods.mjs`, script-запись на самом предмете (`apps/item-script.mjs`).
  `combat/purity-of-battle.mjs` (Дар Кхорна — снимает боевые
  наркотики/психосилы в радиусе), `combat/touch-of-pain.mjs` (Дар Слаанеш —
  безоружные/природные атаки игнорируют T.b и получают Shocking) (wdbc-1rno,
  13.09.2026).
- Ещё именные (wdbc-1rno, кластер Дары Богов/Общие Мутации, 12.09.2026):
  `crimson-angel.mjs` (Багровый Ангел, Кхорн), `cast-out-of-death.mjs`
  (Изгнанный из Смерти, Нургл — регенерация по «Календарю»), `fatalism.mjs`
  (Фатализм, Нургл), `dance-of-deception.mjs` (Танец Обмана, Слаанеш),
  `eater-of-pain.mjs` (Пожиратель Боли, Слаанеш), `egomania.mjs` (Эгомания,
  Слаанеш), `ever-youthful.mjs` (Вечно Юный, Слаанеш), `eye-of-envy.mjs` (Око
  Зависти, Слаанеш), `kiss-of-death.mjs` (Поцелуй Смерти, Слаанеш),
  `hatred.mjs` (Ненависть, Талант), `devourer-of-knowledge.mjs` (Пожиратель
  Знаний, Тзинч — кража Навыка на сутки/навсегда по «Календарю»),
  `perfect-sorcerer.mjs` (Совершенный Чародей, Тзинч — снимает запрет
  Высшего Колдовства по Покровительству), `sundering.mjs` (+`apps/`,
  Разделение, Тзинч — на смерти клонирует САМОГО чемпиона в 2 копии,
  урон копий d10→d5→флэт, откат в конце сцены), `armour-of-the-gods.mjs`
  (+`apps/`, Доспехи Богов, Общие Мутации — выдаёт Элитный архетип
  «Ironclad/Броненосец» без опыта + реальную броню «Божественные Латы»),
  `blessed-fits.mjs` (Благословенные Припадки, Общие Мутации — Оглушение от
  провала переброса за Очко Бесчестия, возврат Очка через
  `combat/condition-ticks.mjs`), `burned-senses.mjs` (+`apps/`, Выжженные
  Чувства, Общие Мутации — второй бросок по таблице чувств, перманентная
  потеря Зрения/Слуха). Общесистемный тест на Жару/Холод (`combat/
  temperature-hazard.mjs` — раньше был только в display-виджете Окружения,
  см. §21) найден и реализован попутно при разборе Бриза (Breeze).
- Ещё именные (wdbc-1rno/wdbc-ux8a, 15.09.2026): `fruit-of-flesh.mjs`
  (+`apps`, Плод Плоти), `soul-seer.mjs` (+`apps`, Душевидец),
  `organ-of-chaos.mjs` (+`apps`, Общие Мутации), `combat/wrapped-in-chaos.mjs`
  (+`apps`, Укутанный в Хаос — направленные штрафы атакующий↔защитник поверх
  паттерна из `combat/defense.mjs`, все 10 субмутаций закрыты),
  `volunteer-actor.mjs` (+`apps`, Доброволец Актёр — Поцелуй Арлекина, полная
  миграция личности через §22 `actor-control.mjs`), `maggot-parasite.mjs`
  (+`apps`, Опарыш-Паразит), `parasite-trait.mjs` (+`apps`, общий Трейт
  «Parasite» — контакт/срыв/слияние характеристик, любой носитель Трейта, не
  только Опарыш; `constants/conditions.mjs::parasiticContact` тикает
  generic-циклом `combat/condition-ticks.mjs`).
- Ещё именные (wdbc-1rno.1, 15-16.09.2026): `prophet-of-gallerpox.mjs`
  (Пророк Гэллерпокса, Нургл — заражение Vehicle/Ship-актора, штраф −30
  против ядов не-Нурглитам на сцене, новый scope "poison" в
  `resolve-test.mjs`), `hidden-threat.mjs` (Сокрытая Угроза, Тзинч — флаг
  «следующая атака Незримая», её собственный −50 к засечению) поверх общего
  примитива «Незримое» (wdbc-1rno.2, 16.09.2026): `rules/unseen-attack.mjs`
  (wp.unseen, isUnseenDetected/markUnseenDetectedUntilNextTurn/hasWarpSight)
  + `combat/unseen-attack.mjs` (_performUnseenDetect, реактивный тест) —
  Уклонение/Парирование ТЕПЕРЬ реально гейтятся, пока цель не засекла атаку
  (attack-card.mjs::defenseSection, клиентский DOM-разблок в hooks.mjs),
  `bronze-myrmidon.mjs` (Бронзовый Мирмидон, Кхорн — редирект попаданий
  Сочленение/Глаз → Рука/Голова у актора с активным Трейтом Machine),
  `black-eyes.mjs` (Чёрные Глаза, Слаанеш — иммунитет к штрафам
  Тьма/Дым/Слабый свет при Cor 60+). Уравнитель (Нургл, `item-rules.mjs::
  opposedTargetRerollRules`) дореализован целиком — вторая половина
  (противник-инициатор встречного теста) теперь тоже форсирует переброс,
  точка принуждения добавлена в `sheets/actor-sheet.mjs::_runTest`.
- Majestic Horns / Величественные Рога (wdbc-1rno.10, 18-19.10.2026) — все
  субмутации, по кусочкам общих примитивов: Корона Рогов — интегральная
  атака; Рога Кровожада — `kind:"attackProp"` (`name:Рога`) с галкой «только
  по псайкерам» (предикат `targetIsPsyker`) и `when.requireRage`;
  Укреплённые Рога — AP против подвида в одной локации (цель `absorption`
  `vsSubtypeAt:<loc>:<подвид>` → `system.absorption.vsSubtypeAt`, читает
  `combat/damage.mjs`) и профили Удара головой с `requiresCapability` вида
  «a+b»; Зрящие Рога — броня глаз (`armour` с `armourLocation:"eye"` →
  `absorption.eyeBonus`, `combat/armor-properties.mjs`) и запрет
  авточувств/визоров (`rules/vision-aids.mjs` ← `apps/effects.mjs::
  isItemActive`); Однорогий — щит одной части тела (флаг
  `shieldHitLocations` на предмете-forcefield, `damage.mjs::
  _shieldCoversLocation`); Рог Чумоноса — `rules/lodged-horn.mjs`: «Обломить
  Рог» ставит метку поверх Проникающего, правило `core.lodgedHorn`
  (`autoFail` с `degrees:3`), отрастание рога 3 ч (`hornRegrowAt`) блокирует
  атаку в `sheets/attack-dialog.mjs`; `integralAttack` умеет формулу рейтинга
  `integralRating`.
- Запись Конструктора «Порча» (`kind:"corruption"`, `rules/corruption-entry.mjs`,
  сверка Главы 3): значение числом или кубиком при получении предмета; пределы
  и условия — «не выше Cor N» (Одержимый: 3d5, не выше 90), «только если Порча
  меньше N», «иначе» (формула на случай невыполненного условия). Условие
  проверяется один раз при выдаче записи; при снятии предмета откатывается
  реально применённая прибавка.

## 13. Демонология: Демоны, Демон-Принц, Одержимость

- «Одержимый» для листа и Проявления определяется одним предикатом
  `rules/predicates.mjs::canManifestPossession` (флаг `system.possessed` ИЛИ
  купленный Элитный архетип «Одержимый»); вкладка — `isPossessed`. Дар
  «Гигант» при выходе из Проявления срезает текущие Раны до максимума
  (`sheets/tabs/possession.mjs::toggleManifest`). Цель «Одержимый» для
  Талантов (`rules/talent-targets.mjs:58`) пока читает только флаг — задача
  `talent-targets-possessed-flag`.

- `data/actor/daemon.mjs`, `demon-prince.mjs` (наследует Daemon);
  `sheets/daemon-sheet.mjs`, `demon-prince-sheet.mjs`.
- `constants/demon-mechanics.mjs` (пантеон/ранги/формы манифестации),
  `demon-prince.mjs` (Дары, пары Трейтов), `demon-weapon.mjs` (Демонические
  Свойства оружия по пантеонам).
- `combat/demon-destabilize.mjs` + `rules/demon-destabilize.mjs` —
  дестабилизация формы демона: реальный тикающий срок вместо справочной
  строки на листе.
- `apps/armiger-weapon.mjs` — демон-Оруженосец, связанный не с токеном на
  сцене (см. `apps/demon-summon.mjs`), а с `system.daemonWeapon` предмета-
  оружия; `rules/armiger-veil-range.mjs` — Завеса вокруг него считается по
  Порче ХОЗЯИНА, не своей.
- Одержимость: `constants/possession.mjs`, `mount-possession.mjs` (демон в
  скакуне/байке), `sheets/tabs/possession.mjs`.
- Лист демона Двойного Духа: Актор «daemon» (копия из Бестиария), ссылка у
  хоста в `system.possession.demonUuid`. Чистая часть — `rules/twin-spirit.mjs`
  (WS/BS/W/Inf/пси-профиль/Локусы демона; Общая Бойня, Аура Хаоса,
  Интроспекция, Ментор, Общее Колдовство, Черты Даров-форм), обвязка —
  `apps/twin-spirit.mjs` (создание листа сокетом `createTwinDemon`, сверка
  по Проявлению из хука `updateActor` в `warhammer-dbc.mjs`). Локус Симбиоза —
  аура с `requireManifested` (`regions/auras.mjs`).
- Разделение Ужасов (Розовый → Синие → Серные, Локус Трансмогрификации):
  `rules/horror-split.mjs` + `combat/horror-split.mjs` (кнопка карточки урона).
- Ритуал Связывания Души: `rules/soul-binding.mjs` + `combat/soul-binding.mjs`
  (встречный тест с карточки ритуала, деление урона Выжигания/Варп-Оружия).
- `rules/daemon-locus.mjs` (радиус Локуса Герольда), `daemonblood.mjs`
  (+`apps`, психосила «Кровь Демонов»).
- Бесчестие: `apps/infamy-points.mjs` (общий пул), `rules/starting-infamy.mjs`,
  `temp-infamy.mjs` (временное, отдельное от обычного).
- Именные: `blood-shield.mjs` (+`apps`), `eternal-war.mjs` (+`apps`,
  Принц Кхейна), `kings-plate.mjs` (+`apps`), `determination-to-fight.mjs`,
  `one-against-a-hundred.mjs`, `dominator.mjs`, `library/avatar-of-slaughter.
  mjs` (+`combat/avatar-of-slaughter.mjs`).
- `sheets/tabs/patron-panel.mjs` — Патрон/Протеже (Наследник, «Помазанник(X)»
  Демона-Принца).

## 13a. Друкхари: Гемункул, Биолаборатория, Осколочное оружие, Боль

- `constants/haemonculus.mjs` (6 ступеней возвышения), `bio-lab.mjs`
  (Ферментный Чан), `drukhari-bio.mjs`, `drukhari-factions.mjs` (Кабал/Культ
  Ведьм/Ковен), `drukhari-gear.mjs` (Клонирующее Поле), `drukhari-armor-
  fields.mjs` (Психокостяной костюм/Призрачная броня), `drukhari-splinter.mjs`
  (каскад яда Осколочного оружия).
- `sheets/tabs/haemonculus.mjs`, `sheets/tabs/pain.mjs` (Очки Боли).
- `apps/skillful-torture.mjs` — восстановление Характеристик от пытки.

## 14. Психосилы, Техночудеса, Мистика, Ритуалы, Варп

- «Усмирение Варпа» (Очко Бесчестия, Cor 20+): кнопки переброса Феномена/
  Прорыва на карточке манифестации — `combat/calm-warp.mjs` (кнопки,
  обработчик в `hooks.mjs`), правило — `rules/calm-warp.mjs`; Черта
  «Имперское Санкционирование» (`trait.imperialSanctioning`) — бесплатный
  переброс Прорыва после оплаченного переброса Феномена.

- Таланты Псайканы с пулами (Sahara 3-28, пачка I1, 26.10.2026): чистая логика —
  `rules/psyker-talents.mjs` (Пропускание `channelOutcome`; Быстрое Плетение
  `fastWeavingGate`/`FAST_WEAVING_FLAG`; Текучее Плетение `fluidWeaveGate`/
  `fluidWeaveMax`; Ключевые Силы `isSignaturePower`/`signatureToggle`), запись
  состояния и карточки — `combat/psyker-pools.mjs` (`processFastWeavingCombatStart`
  из хука `combatStart` в `hooks.mjs`, `manifestActionPlan`/`payManifestAction`, `weaveFluid`,
  `restoreFluidWeavePoint`, `signatureFreeHtml`, `handleSignatureFreeClick`).
  Пул Быстрого Плетения (2 ОД) и «раз в Ход» Текучего — метки актора
  `fastWeavingAp`/`fluidWeaveThisTurn` в реестре `rules/turn-flags.mjs`; очки
  Текучего Плетения и список ключевых сил лежат флагами на самом Таланте
  (`fluidWeaveSpent`, `signaturePowers`) — схем и миграций нет. Окно манифестации
  (`sheets/tabs/psychic.mjs`): галочка пула, строка Пропускания и блок «Ключевая
  Сила» в карточке; вкладка МИСТИКА (`tab-psy.hbs`): панель пулов, звёздочка и
  «Переплести» у силы. Бесплатное Очко Ключевых Сил — раз в Раунд
  (`rules/cooldown.mjs`, ключ `psyker.core.signaturePowers`): переброс психотеста
  (`handlePsyRerollClick`: карточка своей ключевой силы хранит параметры броска во флаге
  `psyManifest`, `executePsychotest` повторяется с `reroll:true`, старая карточка помечена `psyRerolled`;
  прочие перебросы Раунда — 1 Очко Бесчестия), Усмирение Варпа на карточке своей ключевой силы
  (`combat/calm-warp.mjs`) и способность «Успех» (`apps/infamy-points.mjs::spendFreeInfamyAbility`);
  сопротивление чужой силе не делается. Манифестация в бою СПИСЫВАЕТ ОД по полю действия силы
  (`manifestActionPlan`/`payManifestAction`: Полудействие 1, Полное и Длительное 2, Свободное 0, Реакция —
  Реакцией; не хватает — отказ), пул Быстрого Плетения уменьшает это списание. «Переплести» снимает
  поддержание (`combat/psychic-sustain.mjs::sustainOffPatch`) и заводит заново с теми же эPR/Успехами/целью. Тесты —
  `test/rules/psyker-pools.test.mjs`, `test/sheets/psychic-pools.test.mjs`.

- Таланты Псайканы пачки I2 (Sahara 3-28, 26.10.2026): Рана в Реальности, Психический
  Вампир, Варп-Замок. **Рана в Реальности** — чистая логика `rules/wound-in-reality.mjs`
  (`woundSustainSplit`: помеченные флагом `woundFree` силы не снижают тПР — одна правка в
  `rules/character.mjs`; галочка до Cor.b сил, пока платное поддержание 3+ PR —
  `woundFreeToggleGate`), запись и пересчёт радиуса — `combat/wound-in-reality.mjs`
  (хуки `updateItem`/`deleteItem`/`updateActor` в `warhammer-dbc.mjs`). Аура — штатный
  движок `regions/auras.mjs`: на Таланте запись `kind:"aura"` (радиус `ceil(wound/(wound+1))*cor*2`,
  ключ `wound` добавлен в `rules/mech-formula.mjs`, «на всех, включая себя») клонирует Черту-метку
  `packs-src/traits/Wound_in_Reality_Aura…`; числа за каждую бесплатную силу считаются живьём по
  метке: −5 Пси-чутьё и +10 Варп-Нестабильность — источник правил `woundAura` (`rules/sources.mjs`),
  +10 Феномены — `sheets/tabs/psychic.mjs::executePsychotest`, Завеса +1 за каждые 3 силы — для
  всех в ауре, через общий `rules/veil-steps.mjs::veilStepsFor` (см. пачку I4 ниже); Завеса сцены общая. Галочка — в окне манифестации и кнопкой ⌬ в
  таблице сил; снятие поддержания гасит её (`combat/psychic-sustain.mjs::sustainOffPatch` — общий
  набор сбросов поддержания). **Психический Вампир** — `rules/psychic-vampire.mjs` +
  `combat/psychic-vampire.mjs`: кнопка на карточке урона (`combat/damage.mjs`, рядом с «Разрубить»),
  вопрос о душе, W+0, 1d5 Ран/вся Усталость, доза «наркотика» через
  `sheets/tabs/drugs.mjs::weeklyDoseCheck` (Зависимость 6 | W+0 | 6 дней — флаг актора
  `drugWithdrawal`, без нового механизма). **Варп-Замок** — `rules/warp-lock.mjs` +
  `combat/warp-lock.mjs`: кнопка под Феноменом/Прорывом (манифестация и переброс Усмирения Варпа),
  «раз в час» по `game.time.worldTime` (флаг `warpLockUses` на Таланте, ручной сброс на вкладке
  МИСТИКА), метка «не псайкер» `warpLockActive` в реестре `rules/turn-flags.mjs` блокирует
  манифестацию и включение поддержания. Тесты — `test/rules/{wound-in-reality,psychic-vampire,warp-lock}.test.mjs`,
  `test/combat/{wound-in-reality,psychic-vampire,warp-lock}.test.mjs`, `test/documents/wound-in-reality-tpr.test.mjs`.

- Доделки пачки I4 (Sahara 3-28, 27.10.2026, решения владельца): (1) **Завеса персонажа** —
  `rules/veil-steps.mjs` (`sceneVeilSteps` — Завеса сцены/группы сцен, `veilStepsFor(actor)` — плюс
  аура Раны в Реальности, `woundAuraVeil`); читают лист Демон-Принца (`dpVeilSteps`, длительность
  Манифестации) и Призыв демона (`apps/demon-summon.mjs` — срок дестабилизации Рыцаря Бога по Завесе
  там, где стоит призывающий). Позже (Sahara task-df48, 27.10.2026, решение владельца) к тому же помощнику
  подключены ещё двое: тест Навигации (`apps/veil.mjs::_rollNavigation` и подпись модификатора на вкладке
  «Навигация» — `veilNavMod` по Завесе навигатора с его аурой, `rules/veil-steps.mjs::navigationVeil`) и
  книжное «ритуал проводится только при Истончении Завесы +N или выше» (`rules/veil-steps.mjs::ritualVeilGate`,
  число N — поле `system.veilMin` предмета-ритуала: «Призыв Демонического Владыки» +3, «Ритуал Тумана
  Безумия» 1; гейт стоит первым в `apps/ritual-cast.mjs::castRitual`, до требований и броска — ГМу вопрос
  «Завеса слишком плотна (N)… Продолжить?», игроку отказ без траты; предупреждение видно заранее в окне
  «Провести ритуал» и во вкладке «Ритуалы» окна Завесы). Феномен провала ритуала (1d100 + провалы) и таблица
  Феноменов Завесу по-прежнему не читают — книга влияния Завесы на них не даёт.
  (2) **«Агрессия 2» Психического Вампира** — выдаётся само СРАЗУ при возникновении зависимости и держится до её срыва (I5, решение
  владельца 27.10.2026; новая доза его не снимает): поле
  `penaltyDisorder: {name, severity}` в настройках Зависимости (`rules/psychic-vampire.mjs::VAMPIRE_ADDICTION`),
  чистое `rules/drug-withdrawal.mjs::withdrawalDisorders`, обвязка `combat/drug-withdrawal.mjs::syncWithdrawalDisorders`
  (из часов Календаря, `startWithdrawal`, `endWithdrawal`): обычный предмет `mentalDisorder` через
  `sheets/tabs/disorders.mjs::createDisorderItem`, помеченный флагом `withdrawalDisorder` = ключ препарата. Своё
  расстройство игрока с тем же названием не дублируется и не удаляется: его тяжесть растёт на `severity` штрафа
  (потолок 5), исходная пишется во флаг предмета `withdrawalBoost` {key, from, applied}, при срыве снимается ровно
  фактическая прибавка (`текущая − (applied − from)`, правка игрока за это время сохраняется). Общего «расстройства у зависимости» для
  обычных наркотиков нет — поле читает любой препарат, у которого оно заведено (сейчас только Вампир).
  (3) **Переброс психотеста Ключевой Силой откатывает Порчу Варп-Шока** — карточка запоминает начисленное
  (`psyManifest.warpShock`, `sheets/tabs/psychic.mjs`), `combat/psyker-pools.mjs::returnWarpShock` снимает ровно
  столько (не ниже нуля, один раз — отметка `psyWarpShockReturned`), новый результат начисляет заново; Варп-Замок
  Порчу по-прежнему не откатывает. Тесты — `test/rules/veil-steps.test.mjs`, `test/apps/demon-summon.test.mjs`,
  `test/combat/drug-withdrawal-disorder.test.mjs`, `test/sheets/psychic-pools.test.mjs`.

- Психосилы: `data/item/psychic-power.mjs`, `rules/psyker.mjs`, `psy-range.
  mjs` (парсер дальности), `psychic-vessel.mjs` (фамильяр/конструкт-
  манифестация), `constants/{disciplines,psyker,psyker-tables}.mjs`,
  `sheets/tabs/psychic.mjs`. Область Конструктора `power`/`power:<имя>`
  (модификатор/переброс/доп.провалы к манифестации конкретной силы или любой) —
  `rules/item-rules.mjs::scopeTarget`, `rules/resolve-test.mjs::powerScopeApplies`
  (wdbc-4bxa). `system.weaponProps` психосил (Экстремальный урон/Felling/Lance
  и т.п. на психической атаке) — движок готов (`sheets/tabs/psychic.mjs`,
  `aggregateAuto`); rating свойства может быть формулой с «PR» (Blast(2×PR) и
  т.п.), «СУ»/книжным «Успехи» (Devastating Rain) или Cor.b/др. бонусом
  характеристики (Infernal Gaze: Felling(Cor.b)) — резолвится
  `combat/weapon-properties.mjs::resolvePropRating(s, prValue, {deg, rollData, x})`
  тем же безопасным парсером, что и Пробитие психосилы (тот же резолвер, не
  отдельная копия, wdbc-ufns), плюс `mechRollData(actor)` для X.b-нотации;
  дайс-рейтинг (Flame «2d10», Arc «7/2d10+PR») возвращается строкой для
  `new Roll()`, не резолвится числом, «PR» ВНУТРИ дайс-строки тоже
  подставляется (wdbc-lui3/wdbc-kifa/wdbc-cy4z/wdbc-wv8u, 13-14.09.2026) —
  раньше не подставлялось и роняло бросок исключением Unresolved StringTerm.
  «Х» — опциональное item-defined производное значение (`sys.xFormula`, тем
  же языком формул), когда книга вводит одну переменную сразу для
  damage+penetration+rating одного предмета (Vortex of Doom: «Х=½Успехи
  (окр.▲)», wdbc-ufns) — считается один раз в psychic.mjs, подставляется
  текстом в damage (Roll не понимает функции резолвера) и через options.x
  во все резолверы rating/pen того же предмета. `requiredSuccesses` — поле
  НА ЗАПИСИ weaponProps (не в реестре), гейтит применение записи по числу
  Успехов ЭТОГО психотеста (`filterPropsBySuccesses`, Neural Storm/Fire
  Barrage-Bolt-Storm/Force Bolt, wdbc-zlx7); `requiredSuccessesScalesSize` —
  порог ×2 за уровень Размера ЦЕЛИ, проверяется отдельно в
  `hooks.mjs::_applyWeaponPropEffect` в момент клика (Размер известен только
  тогда, кнопка строится раньше выбора цели). Toxic/Haywire — нестандартный
  книжный урон через `rating2` вместо дефолтного «1d10»/табличного значения
  (`damageFromRating2`, wdbc-cy4z). Дуга (Arc) у психосил — кнопка `.wh-arc-btn`
  раньше не рисовалась вовсе (только у обычного оружия, attack-card.mjs);
  теперь строится и в psychic.mjs::executePsychotest тем же гейтом «первое
  попадание достигло arcRating» (wdbc-86rm).
  Контентом заполнены практически все атакующие психосилы с непустым уроном
  (~93 из 847 — остальные не атаки, weaponProps у них пуст правомерно);
  открытые остатки — wdbc-rhst (Energy Surge: профиль атаки по войдшипу, не
  по персонажу — реестр WEAPON_PROPERTIES тут неприменим в принципе, другой
  домен) и Neural Storm (движок не различает «выбрать одно» vs «оба сразу» —
  договорённость на игроке/ГМ по тексту карточки, не энфорсится).
  Позитивные эффекты поддержания к ДРУГИМ тестам (не к своей манифестации, kind:testMod
  modCharBonus:"pr") фиксируют эPR момента каста в `system.sustainedEpr`
  психосилы (по образцу `sustainedDegree`, wdbc-8m0x) — `item-rules.mjs`
  читает его вместо живого `psyker.currentRating`, если не null (wdbc-1wvn,
  14.09.2026). Force Blade (wdbc-vxgd) — первый пример ДИНАМИЧЕСКОГО заполнения
  `system.effects.weaponBuff` игроком через диалог (`apps/force-blade-choice.
  mjs`) вместо ручного авторства Конструктором: игрок тратит Успехи манифестации
  на покупку свойств из книжного прайс-листа (`constants/force-blade-shop.
  mjs`), результат пишется в weaponBuff и читается тем же
  `combat/weapon-mods.mjs`, что и статично прописанные позитивные эффекты — переиспользовать
  этот паттерн, если появится вторая такая сила (флаг `hasWeaponShop`).
  Радиус поддержания (wdbc-efyl, 17.09.2026) — книга у части сил даёт ВТОРУЮ,
  отдельную дальность специально для поддержания (маркер `(П)`, не совпадает
  с дальностью манифестации: Concentration/Концентрация PR×1м/PR×5м и ещё 33
  силы, найдены и сверены построчно с книгой в wdbc-z9jp). Поле
  `system.sustainRange` психосилы (пусто — использовать обычный `range`),
  общая точка входа `rules/psy-range.mjs::sustainRangeText(system)`. Пока
  только хранится и показывается на карточке манифестации — живой геймплейный
  гейт (снятие поддержания при выходе цели за этот радиус) не подключён нигде,
  первый потребитель на очереди — Fruit of Flesh/Плод Плоти (`apps/
  fruit-of-flesh.mjs`, субмутация «Заточение Силы», см. NOTES в wdbc-efyl,
  связано с эпиком wdbc-1rno).
- Техночудеса: `data/item/tech-power.mjs`, `constants/tech.mjs`,
  `tech-imperatives.mjs` + `combat/imperative-bonuses.mjs` + `rules/
  imperative.mjs`, `constants/implant-mechanics.mjs`, `apps/infoguard.mjs`
  (Инфограждение — сопротивление предмета Техночудесам).
- Сила Навигатора: `data/item/navigator-power.mjs`.
- Мистика/Варп: `constants/veil.mjs` (+`veil-icons.mjs`), `apps/veil.mjs`
  (окно ГМа: Завеса/Ритуалы/Навигация/Таро), `apps/veil-overlay.mjs`
  (варп-хоррор при истончённой Завесе).
- Варп-маршруты (wdbc-r0w9, 17.09.2026): `data/item/warp-route.mjs` (мировой
  предмет — не вложен в систему, соединяет ровно две через systemAUuid/
  systemBUuid), `apps/warp-route.mjs` (привязка/отсоединение слотов,
  генератор признаков), `rules/{warp-route,warp-route-traits,warp-guide,
  warp-route-charting}.mjs` (шесть таблиц признаков, капы, Проводники —
  навигатор/психоактивный/демон/одержимый/принц демонов, Усталость,
  Прокладка/Начертание маршрута), `sheets/tabs/warp-routes.mjs` (блок
  «ВАРП-МАРШРУТЫ» на вкладке Мистика — Знание Проводника, `knownRoutes` на
  `data/actor/_creature.mjs`). Подключено в шаги окна «Навигация»
  (`apps/veil.mjs`) — см. также §19 (привязка к Звёздной системе).
- Ритуалы: `data/item/ritual.mjs`, `apps/ritual-cast.mjs`,
  `sheets/tabs/rituals.mjs`, `sheets/ritual-cast-dialog.mjs`. Минимальная Завеса ритуала —
  `system.veilMin` + `rules/veil-steps.mjs::ritualVeilGate` (см. «Доделки пачки I4» выше).
  Ассистенты ритуала — список акторов с ролями «основной/запасной», годность по `assistReq`
  (негодный исключён из броска), Таланты Инструктор / Запасные Планы:
  `rules/ritual-assistants.mjs` (+ включатели `hasInstructor`/`hasFallbacks` в
  `rules/occultist-talents.mjs`); список и галочка — в `sheets/ritual-cast-dialog.mjs`, вопрос о жертве
  запасного на провале — `apps/ritual-cast.mjs::chooseFallbackSacrifice`.
- Рунические Вязи: `data/item/runic-weave.mjs`, `constants/runic-weaves.mjs`,
  `rules/runic-weave.mjs`, `regions/runic-weave-zone.mjs`.
- Таро Императора: `constants/{tarot,tarot-images}.mjs`.
- Именные психосилы/техночудеса: `psalm-unseen-fortress.mjs` (+`apps`),
  `reformation-song.mjs` (+`apps/reformation-song-dialog.mjs`),
  `bone-song.mjs`, `song-of-swiftness.mjs`, `wraithbone-song-dialog.mjs` (общий
  диалог трёх Техник Певцов Кости), `spirit-talk.mjs`, `preservation.mjs`,
  `just-the-light.mjs`, `conjure-wraith.mjs`, `dread-wail.mjs` (+`apps`),
  `resplendent-raiment.mjs` (+`apps`), `apps/herd-spirits-summon.mjs`,
  `apps/demon-summon.mjs`.
- **Фокус Дисциплины (wdbc-l6zg, 14.09.2026) — ЧИСТО ДАННЫЕ, без игрового
  эффекта.** `system.psyker.focusDisciplines` (выбор игрока) +
  `rules/psy-focus.mjs::effectiveFocusDisciplines` (объединяет
  с дарованным способностями — первый потребитель `rules/perfect-sorcerer.mjs
  ::PERFECT_SORCERER_FOCUS_DISCIPLINES`), `constants/disciplines.mjs
  ::NO_FOCUS_DISCIPLINES/canHaveFocusDiscipline` (книжный список дисциплин без
  Фокуса). Видно на вкладке МИСТИКА (чипы в панели ПСАЙКЕР + бейдж «★ Фокус» на
  строке психосилы своей дисциплины), но у пометки нет механических
  последствий: книжный эффект Фокуса (изучение психосилы без «изучения», только
  за опыт; обучение других) висит на ещё не существующей в системе механике
  изучения психосил (wdbc-1rno) — когда она появится, читает отсюда же.
- **Предмет-Психофокус и его качество (21.10.2026, PR #550) — это ДРУГОЕ, не
  Фокус Дисциплины выше.** Вещь Psy Focus / Психофокус (core.json стр.243),
  ради которой работает Путь Силы «Психофокус» (`constants/psyker.mjs::PSY_PATHS.
  psychofocus`, свободный тест W+0 в `sheets/tabs/psychic.mjs::executePsychotest`).
  Игрок привязывает предмет на вкладке МИСТИКА (`system.psyker.focusItemId`,
  Дисциплина резонанса — `…focusResonance`); читатель —
  `rules/psy-focus.mjs::focusQualityEffect/focusRollResult`: Good.Q +5 к бонусу
  фокуса на силах резонирующей Дисциплины (только при успехе), Best.Q ещё и
  без штрафа крит. провала. Руны Сигиллитов («считается Best.Q») этого не
  получают — wdbc-b8n4f.
- Руны Сигиллитов: `rules/sigillite-runes.mjs` (пул `system.sigilliteRunes`,
  производный максимум 20 + Библиотека Рун × Бонус Интеллекта + ступени
  Forbidden Lore (Archeotech), цена манифестации бPR×2, Рунный Удар),
  `rules/sigillite-runes-combat.mjs` (установка пула в бPR на старте боя и
  начисление в начале своего Хода — хуки `combatStart`/`updateCombat`),
  Путь Силы `PSY_PATHS.sigillite` поверх обычного конвейера
  (`sheets/tabs/psychic.mjs`), ячейка «Руны N/M» в шапке листа. Включается
  Чертой «Магия Сигиллитов»; контент — `packs-src/traits/Элитные_архетипы/
  Сигиллит/`, Таланты — `packs-src/talents/Элитные_архетипы/Последователь_Ордена_Сигиллитов/`
  (папка названа по имени архетипа: замок папки в пикере сверяет имя). Не Состояние: у записи
  реестра Состояний нет поля под растущий максимум.
  Сделано и подтверждено живой проверкой 12.09.2026 (wdbc-fsl9 закрыт,
  чек-лист wdbc-lx57 — 9 из 9 без расхождений). Числами подключены три
  Таланта из шести; остальные три — открытые тикеты wdbc-p2it (Заготовленная
  Руна), wdbc-exjp (Импровизированная Руна, Прометеев Огонь — обоим нужен
  список изученных Рун), wdbc-qd6w (сочетание механик Пути, Тауматургия,
  −30 обнаружению манифестации).
- Огонь Души / Soulfire (`combat/soulfire.mjs`, 23.09.2026) — кнопка силы
  рядом с каждой кнопкой урона E(Fl) своего псайкера (впрыскивается в
  `hooks.mjs` renderChatMessageHTML); открывает обычное окно манифестации
  (`showManifestDialog(actor, item, {onResult})` — executePsychotest отдаёт
  исход через `opts.onResult`), при Успехе: +PRd5 к попаданию, флаг
  `ignoreSubtypeImmunity` (combat/damage.mjs пропускает
  `damageImmunity.subtype.*`), псайкеру PR+1d5 в `system.charDamage.wp`.
- Доп. профиль психосилы (`system.profiles[]`) понимает Пробитие формулой и
  формульные рейтинги в `propsText` (wdbc-1mwm9) — выбор типа урона силой
  (Опустошительный Дождь: огонь/яд) делается профилем.

## 15. Крафт, Мастерская, Качество, Разгрузка

- `constants/craft.mjs` (движок Крафта/Исследований) + `craft-icons.mjs`,
  `apps/craft-workshop.mjs` (отдельное окно), `sheets/tabs/craft.mjs`
  (то же на листе), `rules/craft-advantage.mjs` (Преимущество на тестах).
- Итог проекта-Исследования (книга — глава «Исследование», стр. 21-22):
  `rules/research-findings.mjs`, вызывается из `craft-workshop.mjs::
  _finishResearch` при заполнении Банка. Чертёж/Истинное имя/Иное — предмет
  `gear`; Психосила/ритуал/вязь — `psychicPower`/`ritual`/`runicWeave` по
  выбору игрока (книга называет все три подряд); «Изучение» (Logic «вместо
  создания знаний») — без предмета, только запись в Журнале. Все виды
  фиксируются в Журнале Исследований (флаг `warhammer-dbc.researchJournal`
  на крафтере) — показан ТОЛЬКО на вкладке КРАФТ листа персонажа
  (`sheets/tabs/craft.mjs::craftTabContext`), не в отдельном окне
  «Мастерская» (party-инструмент без одного владельца-актора). Гейтинг
  Крафта по владению Чертежом — НЕ сделан (решение владельца: книга отдаёт
  это целиком ГМу, не формализуем).
- Обучение (книга, стр. 22) — 4-й режим проекта Мастерской (`mode:"training"`):
  `constants/training.mjs` (данные/UI-выборки), `rules/training.mjs` (чистая
  логика — целевой запас xp, месячный журнал курсов по игровому календарю,
  combined-тест учителя, формула xp), `rules/training-advantage.mjs` (Teacher/
  Учитель, Clear Mind/Чистый Разум), вызывается из `craft-workshop.mjs::
  _rollTrainingSession`/`_finishTrainingCourse`. Учитель + до I.b учеников
  (10×I.b — Teacher), каждый сеанс = смена Крафта для Усталости/монотонности;
  по 8 сеансам — ОДИН combined-тест учителя Trade(Instructor)(I)+10 (+
  Charm/Logic/Intimidate при выборе) и у каждого ученика свой тест I/Logic;
  xp = 5×(Успехи учителя+ученика, Провалы не вычитаются) уходит ТОЛЬКО в
  целевой запас (флаг `warhammer-dbc.trainingEarmarks` на ученике) — тратится
  автоматически и только на покупку именно той цели (`sheets/tabs/advance.mjs`,
  4 точки покупки: Характеристика/Навык/Групповой Навык/Талант), излишек сверх
  цены теряется. Месячный лимит ученика (½I.b, окр.▲; 2×I.b учителя — NPC у
  Teacher) — флаг `warhammer-dbc.trainingCourseLog`, скользящее окно по
  `SECONDS_PER_MONTH`. Klaivex подключён 16.10.2026: учитель с этим Талантом
  получает в списке «Чему учим» отдельную цель «Искусство Инкубов»
  (kind:"archetype"), при успехе финального теста курса ставит флаг
  `warhammer-dbc.trainingEliteDiscounts` (НЕ xp-запас, список имён архетипов),
  `apps/elite-buy.mjs::eliteCostFor` халвит цену архетипа Инкуб, покупка
  снимает одну запись. НЕ подключено: Interpreter (Преимущество на тесты
  «Транскрипции» — такой механики в коде нет вовсе), первая половина Clear
  Mind (обучение Пути — Пути Аэльдари не покупаются за опыт) — обе честно
  задокументированы в `capabilities.mjs`, см. bd `wdbc-5yafq`.
- `constants/quality.mjs` — движок Качества снаряжения (Poor…Artisan). Читатели
  (core стр. 165, 227): Надёжность/тест/урон/Primitive оружия — `combat/attack.mjs`;
  Перегрузка щита — `combat/shield.mjs`; +1 AP брони и Max.A —
  `rules/character/armour.mjs`, `combat/armor-mods.mjs::armorAgilityCap`; −10 к
  Избирательной по сочленению/визору (`armorQualitySelectivePenalty`, окно атаки) и
  +2 AP им у Best.Q (`combat/armor-properties.mjs`, флаг `qualityJointAp`); Poor.Q брони
  −10 на тесты Ловкости (`rules/situational.mjs::poorArmourAgilityPenalty`); запас воздуха
  Void — `rules/void-air.mjs`; «прочее снаряжение» — строка качества в тесте, где предмет
  даёт бонус (`rules/resolve-test.mjs::rollModsFromRules`, `gearQualityRollMod`; не для
  предметов со своим `qualityEffects`, имплантов и кибернетики).
- `constants/rig.mjs` + `apps/rig-manager.mjs` — Разгрузка (слотовая модель).

## 16. Хирургия, Импланты, Кибернетика, Геносемя

- `data/item/implant.mjs` (механика), `cybernetic.mjs` (просто замена части
  тела, механику несёт implant).
- `constants/body-map.mjs` (классификация по частям тела), `implants.mjs`
  (заготовки от архетипов — запас), `implant-mechanics.mjs`.
- Импланты Механикум (Еретех/Технодесантник): выдача — `apps/mechanicus-
  implant-grant.mjs` (из компендиума, уже установленными); модификаторы по
  Качеству — записи «Модификатор теста» с условием по Качеству на самих
  имплантах (области `noosphere`/`coilCharge`); Катушка Потенции (−1 Усталость
  за 2⚡, зарядка Электу-Индукторами) — `rules/potentia-coil.mjs` + кнопки
  вкладки ТЕХ (`sheets/tabs/tech.mjs`).
- `apps/surgeon.mjs` (Хирургикон) + `surgeon-plan.mjs` (парная имплантация).
- `rules/cybernetic-excellence.mjs` + `apps/cybernetic-excellence.mjs`
  (синхронизация Трейта «Многорукий» с покупками Таланта).
- `apps/implant-bestq-choice.mjs` (wdbc-ukpu, 10.09.2026) — диалог выбора
  бонусного эффекта Best.Q-биоимплантов Друкхари при смене Качества на
  Высшее: `system.bestQualityEffects` (варианты из книги, `tools/bestq-
  implant-options.mjs`) → выбор пишется в `system.chosenEffects`, каждый
  доп. эффект (включая повтор) поднимает `system.availability` на 1.
  Хуки в `warhammer-dbc.mjs` (`createItem`/`updateItem`), кнопка на листе —
  страховка на случай отменённого диалога.
- `migrations/gene-seed-cleanup.mjs` — чистка снятой системы Органов Геносемени.

## 17. Миньоны, Орды, Отряды, Формирования, Командование

- «Превратить в Миньона» (копия актора типа minion): `apps/minion-convert.mjs`
  (wdbc-v99a). «Не считать вес снаряжения» (флаг ignoreWeight):
  `rules/encumbrance.mjs::ignoresWeight` (wdbc-zy93).
- Миньоны: `data/actor/minion.mjs`, `constants/{minions,minion-traits}.mjs`,
  `rules/minion-build.mjs`, `apps/{minion-creator,minion-talent,minions}.mjs`,
  `sheets/minion-sheet.mjs`, `sheets/tabs/minions-panel.mjs`.
- Орды: `data/actor/horde.mjs`, `rules/horde.mjs`, `horde-convert.mjs`
  (+`apps`), `horde-damage.mjs` (+`combat/horde-damage.mjs`),
  `horde-geometry.mjs`, `combat/horde-psych.mjs`, `combat/horde-tokens.mjs`,
  `sheets/horde-sheet.mjs`. Размер по Магнитуде в попадании/Скрытности —
  `rules/predicates.mjs::hitSizeOf`; ОД Орды — общая экономика действий
  (`combat/action-economy.mjs`, Реакции только в свой Ход); «Тем же действием»
  и по броску на цель — `horde-sheet.mjs::_confirmHordeAttack`; Огонь по Орде —
  `combat/horde-psych.mjs::rollHordeFlameTest`.
- Отряды: `data/actor/squad.mjs`, `rules/squad.mjs`, `squad-roles.mjs`,
  `constants/squad.mjs`, `sheets/squad-sheet.mjs`.
- Формирования («Книга Битв»): `data/actor/formation.mjs`, `rules/formation.
  mjs`, `constants/formation.mjs`, `sheets/formation-sheet.mjs`. Подключается
  флагом `battleBook` (см. §26) — единственная фича, добавляющая свой тип
  актора.
- Командование/Присутствие: `rules/command.mjs`, `sheets/tabs/command.mjs`
  («Под моим Присутствием» — командование не входящими в отряд). Что до
  бойца доходит — `commandReachFor` (Орда, Оглох/Без сознания, проваленная
  Мораль `members[].moraleLost` → только «Укрепление Морали»/«Храбрость»).
  Тесты Морали и Сломленного Отряда бойцов — через `rules/morale-test.mjs`
  (W+0, провал ставит moraleLost).
- Бонусы Команд в бросках подчинённых: `rules/command-effects.mjs` (чисто:
  Короткие — наибольшая, Воля Командира, Храбрость-переброс, Прикрытие,
  ½ P.b командиров, F.b×2 подчинённых) + `combat/command-state.mjs`
  (источник правил «command», срок до Хода отдающего, конец боя, провал
  Морали → флаг commandLost / снятие Команд Командира + «Скрыть трусость»;
  `handleMoraleFailure` возвращает откат — `revertMoraleFailure` при
  отменённом провале Страха (переброс Демона, «Вера в прошлое»),
  «Храбрость» снимает Подавление/Шок, «Особая Тактика» — временный Талант).
  Отряд: Подвиг и Ход по Брифингу — `sheets/squad-sheet.mjs`.
  Там же в command-state: Синхронный Натиск (кнопка Давления после
  рукопашной, `combat/attack.mjs`), Залповый Огонь (−1 ОД Прицеливанию,
  `combat/aiming-action.mjs`; счётчик стрелков → тест Подавления),
  «Прикрытие» (чужая Реакция в 3 м и Парирование +1 Размер,
  `combat/defense.mjs`), Концентрация огня (кнопка «Тройка», метка focusFire
  → +2 куба и −20 Избеганию в `combat/attack.mjs`), тест W±Слаженность при
  контроле разума (`rules/actor-control.mjs::establishControl`).
  Дрессировка — флаг `system.command.training` на панели «Под моим
  Присутствием»: Survival(P), P.b животных, лимит Успехов 2+продвижения.
  Потолок Успехов по Риску действует и на Координатора.
- Таланты «Лидерство» (глава 3, Sahara 3-ac78, 19.10.2026, доработка тем же
  днём по разбору «почему частичные заглушки»): 19 из 19 имеют код в
  `rules/leadership-talents.mjs` (Rancor, Bravado, Camaraderie, Eloquence,
  Duty Above All, Iron Discipline, Air of Authority (лимит целей
  Command/Intimidate F.b/×20, показан на вкладке Социум), Frontline
  Commander, Protege, Radiant Presence и Into the Jaws of Hell (галочки
  диалога во всех 3 тестах Морали — Страх/Подавление/Запугивание, плюс
  Полевая Казнь на стороне цели, не геометрия сцены), Living Legend, War
  Chant (переброс Морали Лидеру/подпевающему подчинённому, +3 Intimidate за
  подпевающего, +1 Успех Команде против подпевающего — раздача 3 эффектов
  Присутствия и лимит W.b×2/×20 получателей честно не смоделированы), Rally,
  Bring It Down! — часть полная, часть честно частичная, см. notes каждого
  Таланта в `packs-src/talents/Лидерство/`) + `combat/field-execution.mjs`
  (Field Execution — опосредованный тест Intimidate(W) vs W+0) +
  `combat/fanatic-redirect.mjs` (Back to Back — раздача Трейта Fanatic;
  карточка атаки сама находит носителей Fanatic в базовом контакте с целью
  и считает «раз в Раунд без Реакции» через `rules/cooldown.mjs`, сам
  перенос урона — ручная кнопка «Применить урон» по выделенному токену, как
  и раньше — см. bd wdbc-3w7lo).
  Живая проверка не пройдена — bd wdbc-veuno (расширен список проверки).

## 18. Техника (Vehicles)

- `data/actor/vehicle.mjs`, `rules/vehicle.mjs`, `constants/{vehicle,
  vehicle-traits}.mjs`.
- `data/item/{vehicle-gear,vehicle-trait}.mjs`, `migrations/
  vehicle-trait-effects.mjs`.
- `constants/vehicle-weapons-library.mjs` — библиотека Орудий Техники.
- `combat/vehicle.mjs` — Вираж (Реакция водителя: driver→pilot→commander;
  экипажа нет — без траты)/Таран/Трудный Ландшафт/урон по стороне брони.
- `sheets/vehicle-sheet.mjs`.
- Пилот Дредноута — см. §9 (`rules/dreadnought.mjs`).
- **Шагоход (Walker)** — `rules/walker.mjs` (арифметика без Foundry) +
  `combat/walker.mjs` (обвязка): Ходовая «Шагоход» двигается и бьёт КАК
  ПЕРСОНАЖ, поэтому её Парирование/Уклонение (−Размер×10, Уклонение
  комбинировано с Operate−10), Натиск (+20 рукопашной машины на Раунд),
  Опрокидывание вместо сбивания с ног, поворот 180° вне Хода (Combat Master
  пилота — до ½WS.b раз) и «всё оружие за одно действие» считает пилот, а не
  машина. Дословный текст девяти книжных пунктов —
  `constants/vehicle.mjs::CHASSIS_FULL_NOTES.walker`.
- **Выбор стороны брони при атаке персонажа по технике** (wdbc-kp1o,
  11.09.2026) — `sheets/attack-dialog.mjs` + `sheets/attack/{dialog,form,
  markup}.mjs` показывают Лоб/Борт/Корму и опцию «Избирательная атака в
  Корму −20» (с Лба/Борта), когда цель — vehicle; проброс до
  `damageData.side` через `combat/attack.mjs` → `combat/attack-card.mjs` →
  `hooks.mjs` → `combat/damage.mjs` (fallback на `"side"`, если сторона не
  выбрана). Реализует п.9 Шагохода выше: `rearCalledShotBlockedByWalker =
  isMelee && isWalkerVehicle(target)` — рукопашная Избирательная атака в
  Корму по Шагоходу запрещена, дальнобойная и атака по обычной технике —
  разрешена.

## 19. Корабли, Космический бой, Звёздные системы

- `data/actor/ship.mjs`, `rules/ship.mjs`, `constants/ship.mjs`.
- `constants/{ship-combat,ship-corruption,ship-properties,ship-quality,
  ship-tokens}.mjs`.
- `data/item/{component,ship-hull,cargo,torpedo,small-craft,celestial-body}.
  mjs`.
- `data/actor/star-system.mjs`, `constants/star-system.mjs`,
  `constants/warp-travel.mjs` (варп-переходы). Блок «ВАРП-МАРШРУТЫ» на листе
  системы — привязка мировых предметов типа `warpRoute`, см. §14.
- `apps/{ship-hud,ship-hull,ship-hull-library,systems-overview}.mjs`,
  `sheets/{ship-sheet,hull-picker,star-system-sheet}.mjs`.
- `combat/{ship-attack,ship-node-damage}.mjs` — движок автоматизации боевых
  Свойств узлов и реакции узла на повреждение.
- `migrations/ship-hulls.mjs` — перевод легаси-узлов «корпус» на shipHull.

## 20. Фракции, Отношения, Социум

- `data/item/faction.mjs` (дерево принадлежностей), `rules/factions.mjs`
  (наследование Ненависти по иерархии), `constants/relations.mjs` (ступени
  отношений по социальным Умениям).
- `apps/{faction-cache,faction-roster,actor-factions}.mjs`.
- `sheets/tabs/social.mjs`, `rules/social.mjs` (что считается «социальным»),
  `rules/talent-targets.mjs` (цели Hatred/Peer/Enemy), `apps/target-choice.
  mjs`.

## 21. Календарь, Сессия, Окружение, Сцена, Жизнеобеспечение

- `constants/imperial-calendar.mjs` + `apps/imperial-calendar.mjs` — уже в
  AGENTS.md.
- `apps/game-session.mjs` — уже в AGENTS.md (кнопки «Сцена»/«Сессия»).
- `constants/environment.mjs` + `apps/environment.mjs` (окно+виджет
  Погода/Температура/Гравитация/Радиация), `apps/scene-settings.mjs` (общая
  страница настроек сцены). Тест на Жару/Холод (`rules/temperature-hazard.
  mjs` + `combat/temperature-hazard.mjs`, wdbc-1rno, 12.09.2026) — раньше
  `constants/environment.mjs::tempEffect` (штраф T + частота) был подключён
  ТОЛЬКО к отображению в виджете, ни для кого не катался; теперь кнопка в
  самом виджете реально катает тест (worldTime-кулдаун по частоте книги,
  провал — Усталость+1, тот же приём, что Лучевая болезнь `combat/
  radiation.mjs`). Аналогичный по форме штраф за сильный ветер (`WEATHER`,
  ключ "wind") и урон трения атмосферы на входе с орбиты по-прежнему НЕ
  реализованы вообще — ни числа, ни формулы для них в системе нет.
- **Вакуум и Взрывная Декомпрессия (core стр. 483, 25.10.2026):** флаг сцены
  `env.vacuum` (категория «Вакуум» окна «Окружение», строка и кнопка 🎲 в
  виджете). Чистая часть — `rules/vacuum.mjs` (защита `voidArmourOf`: надетая
  непробитая броня со свойством `void`; Порог T+0 либо Trade (Voidfarer)(T)+10,
  что выгоднее; задержка дыхания −30 и +1d5; урон = числу Провалов; радиус
  Декомпрессии 10×ширина пробоя), обвязка — `combat/vacuum.mjs` (тест в начале
  Хода из `hooks.mjs::updateCombat` и по кнопке виджета; Blinding(0) при
  открытых глазах; шаблон Декомпрессии через `combat/templates.mjs`, один бросок
  2d10 на всех накрытых без пустотной брони). Преимущество Крепкого как Камень
  — `squat-traits.mjs::vacuumResistReroll`; область правил `vacuum`
  (`ctx.vacuumTest`, `resolve-test.mjs`).
- `apps/scene-nexus.mjs` + `constants/scene-nexus.mjs` — Нексус Сцен (группы
  сцен, телепортация).
- `constants/vitals.mjs` — Голод/Жажда/Сон, авто-прогресс по `worldTime`.
- `apps/callouts.mjs` — выноски на картинке сцены.

## 22. Требования, Условия, Возможности — инфраструктура конвейера правил

Записи-скрипты (kind:"script") Конструктора «МЕХАНИКА» — кнопки «▶ Запустить»; при
выдаче предмета код срабатывает только у записи с `scriptOnGrant` («При выдаче»,
`apps/mechanics.mjs::applyMechEntry`, 29.09.2026). Пассивным записям (стартовое
расстройство, флаг Таланта) флаг ставить, кнопкам с ценой/откатом — нет.
Сдвиг места попадания (Военная зона): `rules/hit-location-shift.mjs`.

Не отдельная игровая механика, а движок, на котором держится почти всё выше.
Смотреть сюда, когда речь о том, «как записать новое условие/возможность», а
не о конкретном Таланте:
`rules/flags.mjs` (`grantFlag`/`hasRuleFlag` — ядро системы возможностей),
`constants/capabilities.mjs` + `capability-forms.mjs` (реестр имён и форм без
читателя), `item-marker.mjs`, `ability-by-key.mjs`, `item-rules.mjs` (мост
Конструктор→конвейер теста), `predicates.mjs`, `req-atom.mjs`, `mech-when.
mjs`, `mech-formula.mjs` (мини-DSL формул), `effects.mjs` (реестр `kind`),
`source-registry.mjs` + `sources.mjs` + `collect.mjs` (сборка и отбор
источников правил — про цикл импортов см. AGENTS.md), `toggle-abilities.mjs`
(+`apps`), `cooldown.mjs`, `temp-grant.mjs`, `supply-timer.mjs`, `turn-flags.
mjs`. Реестр ключей ActiveEffect — `constants/effect-keys.mjs` (уже в
AGENTS.md).
- `rules/actor-control.mjs` (+`apps/actor-control.mjs`) — общий примитив
  «контроль над чужим актором» (флаг `controlledBy`, длительность
  permanent/round/battle/worldTime, честный контест через синтетический
  `techDef` в `combat/techniques.mjs::_showContestDialog`, GM-relay смена
  владения/`User#character`) — заведён под Volunteer Actor (wdbc-ux8a,
  15.09.2026), переиспользован без изменений для механики Паразита (см. §12).

## 23. Требования Талантов — текстовый разбор

- `constants/talent-requirements.mjs` — разбор строки «Требования» и сверка с
  листом. `constants/talents-library.mjs` — библиотека для наполнения
  компендиума при первом запуске.

## 24. Химия, Болезни

- Химия/наркотики/яды: `data/item/drug.mjs`, `sheets/tabs/drugs.mjs`.
- Яды (wdbc-x1nz.4): Качество яда больше не даёт владельцу ложный бонус
  «на тесты с этим снаряжением» (`constants/quality.mjs` — `drug` теперь своя
  категория, не `misc`) — вместо этого спасбросок ЦЕЛИ (`poisonTestChar`/
  `poisonTestMod` из схемы предмета, раньше их никто не читал) с модификатором
  Качества (Poor+10/Good−10/Best−20, `rules/poison-resist.mjs`), карточка
  через `test-card.mjs`. Эликсиры не действуют на Парий (`PARIAH_SELF`) и на
  персонажей с суммарным встречным бонусом ≥+20 против психосил (тег
  `psychicThreat`), кроме носителей Bastion of Iron Will.
- Болезни: `data/item/disease.mjs`, `constants/diseases.mjs` (справочник
  богов — сами болезни в компендиуме), `sheets/tabs/diseases.mjs`.
- **Тест заражения (wdbc-dbveg, 25.10.2026):** у болезни структурное поле
  `system.vectorTests` [{label, char, mod}] — пути передачи с Порогом T±N
  (13 из 18 болезней; «на усмотрение МИ» и авто-заражение полей не несут,
  сверка с текстом — `test/data/disease-vectors-vs-book.test.mjs`). Кнопка 🎲
  «Заражение» в списке болезней вкладки ЭФФЕКТЫ → `combat/disease-infection.mjs`
  (`rules/disease-infection.mjs` — чистая часть): провал включает болезнь.
  Область правил `disease` (`ctx.diseaseTest`); Преимущество Крепкого как
  Камень и Живучести Сплайса (`resist.diseaseAdvantage`) —
  `squat-traits.mjs::diseaseResistReroll`; носитель Метки Нургла не заражается
  (`rules/disease-immunity.mjs`).

## 25. Стремления (Aspirations)

- `constants/aspirations.mjs`, `data/item/aspiration.mjs`, `apps/aspirations.
  mjs`, `sheets/tabs/aspirations.mjs` — три фиксированных слота
  Гордость/Мотивация/Позор (Black Crusade, стр. 22; порядок `ASPIRATION_TABLES`).
- Бонусы применяет НЕ вкладка, а Механика записей пака `packs-src/aspirations`:
  выбор в слоте выдаёт актору копию Стремления (`grantAspiration`), Конструктор
  считает её как у Расы. Сторож пака — `test/data/aspirations-pack.test.mjs`
  (Механика = строка модификаторов; описание = текст книги из core.json).
- Особые записи (04.10.2026): «Совершенство» — флаг `charPick` вместо готовых
  записей, диалог «+5 одной, −3 двум другим» при выдаче
  (`rules/aspiration-char-pick.mjs`); «Растраты» — возможность
  `creation.equipPointsPenalty` (−1 Inf.b в пул Очков Снаряжения,
  `rules/equip-shop.mjs::equipPointsInfBonus`); «Инновация» — Навык Ученые
  знания +10 и возможность `craft.researchBonus` (Мастерская, режим
  Исследование, `rules/craft-advantage.mjs::researchBonus`); «Богатство» —
  `equipCategoryPack:"physical"` («любой предмет снаряжения», те же семь
  категорий, что у магазина Очков Снаряжения).
- Слот можно пометить `noMods` («без модификаторов», книга: «игнорируя
  модификаторы») — запись остаётся, носитель Механики не выдаётся; кнопка 🎲
  бросает d10 по таблице слота (`rules/aspiration-sources.mjs::aspirationByRoll`).

## 26. Подключаемые подсистемы (флаги в Настройках)

`constants/features.mjs` — реестр `FEATURES`, ключ → что гасит выключение.
Уже описан в AGENTS.md как «Активатор источника в Настройках» — таблица
текущих ключей: `battleBook` (Формирования), `aeldariBook` (раса открывается
только с флагом), `homeworlds`, `divinations`, `helmetless`, `armourHistories`
(последние четыре — только добавляют поля/вкладки существующим листам, тип
актора не заводят).

## 27. Синхронизация мира с паками, Книги, Когитаторы

- `apps/content-sync-app.mjs` + `content-sync.mjs` — окно «Обновить мир»,
  диффинг предметов актёров против пака поле-в-поле; `migrations/
  content-sync-baseline.mjs` — бутстрап опоры для трёхстороннего диффа.
- `apps/books.mjs` — Книги системы как компендиумы Journal Entries.
- `apps/cogitator.mjs` — Когитаторы (постоянные терминалы-консоли).
- `apps/compendium-browser.mjs` + `compendium-filters.mjs` — Обозреватель
  компендиумов.
- **Реквизиция («Достать снаряжение», 25.10.2026):** `apps/requisition.mjs`
  (кнопка 🛒 во вкладке «Снаряжение», тест Inf через `_rollCharacteristic`),
  чистые таблицы стр. 165 и снижение Редкости Талантами (Повелитель Войны,
  Древний Воин, Разгадыватель Ритуалов) — `rules/requisition.mjs`; галочки
  Чрезмерного Богатства / Сети Контактов / Дела Фактотума и авто +20 Повелителя
  Войны — источник `requisitionTalents` (`rules/requisition-talents.mjs`,
  область `requisition` в `resolve-test.mjs`). «Кибернетика» Повелителя Войны —
  вся имплант-техника (Кибернетика, Бионика, Псибернетика, Механикус,
  Скитарии: `IMPLANT_TECH_CATEGORIES`, решение владельца 26.10.2026);
  Археотех, биоимпланты Друкхари и органы Астартес не входят. **Режим «Узел
  корабля»** (27.10.2026, Книга Пустоты, «Реквизиция узлов»): третья кнопка
  первого окна «Достать снаряжение» → выбор компонента из `ship-components`,
  Редкость — `system.rarity` узла, Качество, вместо Количества — таблица по типу
  узла (`NODE_TYPES`/`NODE_KIND_TYPE`/`nodeTypeOf` в `rules/requisition.mjs`:
  оружейные −30 = все `kind:"weapon"`, эфирные −20 = `augur`, энергетические
  −10 = `voidShield` и `warp`, структурные 0 = всё остальное, в т.ч. спорные
  `drive`/`gellar`/`astropathic`/`occulum`/`bridge`); контекст теста
  `requisitionNode`/`requisitionNodeType`; +10 Дела Фактотума цепляется сам.
  Узел персонажу не выдаётся (ставят на корабль сами), срок установки не
  ведётся (решение владельца 26.10.2026). Тесты — `test/rules/requisition-node.test.mjs`.
  **Место реквизиции узла** (27.10.2026, Sahara 10-4eac): в том же режиме окно
  даёт выпадающий список «Место» — все 20 строк «Таблицы Модификаторов
  реквизиции» Книги Пустоты (данные — `constants/requisition-places.mjs`,
  расчёт — `rules/requisition-places.mjs::placeEffect`, подключено в
  `requisitionPlan(…, {place, placeFlags})`): сдвиг Редкости узла на шаг
  (Захолустье/Штрафная колония +1, Колония — Необходимым +1, Улей/Крупная
  судоверфь/Адская кузня −1, Агромир/Мир-крепость — орудиям, Мир-кладбище —
  Дополнительным, Мир удовольствий — узлам с Enduring/High Spirit, Мир-храм —
  узлам папки «Вера» при Peer (Ecclesiarchy), База Флота/Мир-кузня — при Peer
  (Imperial Navy / Mechanicus) с оговорками по Археотеху/Ксенотеху), −10 к тесту
  (станция в глубоком космосе, пиратская станция), недоступность (Дикий/
  феодальный, нет нужного Peer, Ксенотех на Улье/Базе Флота) — отказом с
  причиной, кнопка «К тесту Inf» гаснет. Peer читается с листа
  (`peerTargetsOf`, точный ключ фракции Imperial Navy / Mechanicus /
  Ecclesiarchy, БЕЗ наследования по дереву: Peer Империума не годится — решение
  владельца 27.10.2026); сюзеренство Вассального мира, Peer
  контролирующей фракции Адской кузни и решение МИ на Демоническом мире — галочки
  под списком. Таблица относится к узлам, в обычной реквизиции снаряжения места
  нет; колонка «Установка» и «+10/+20 к Длительному ремонту» не ведутся. Тесты —
  `test/rules/requisition-places.test.mjs`.
- **Cover Up / Работа под Прикрытием (26.10.2026):** блок «ЯЧЕЙКИ АГЕНТОВ» на
  вкладке СОЦИУМ у носителя Таланта — `sheets/tabs/cover-up-panel.mjs` +
  `rules/cover-up.mjs` (таблица книги Inf 1–4 → Х-ки агентов и Уровень
  Реквизиции); ячейки — флаг актора `flags.warhammer-dbc.coverUpCells`, схема
  актора не тронута. Уровень Реквизиции справочный, в тест Реквизиции не входит;
  Inf персонажа не списывается, но с 07.11.2026 (wdbc-f06dv) в шапке блока
  показан остаток «Inf на листе минус вложено в платные ячейки» (вычисление,
  `infRemaining`); у ячейки есть галочка «бесплатная» (Отступник — «суммарно на
  10 Inf без траты Inf», Происхождение Аэльдари «Три Разговора, Один Нож» —
  ячейка 2 Inf без платы): такая в остаток не вычитается, лимит 10 Inf не
  проверяется. С 08.11.2026 галочка (и колонка «Беспл.») есть только у Архетипа
  «Отступник» (`system.archetype` = renegade) и банды корсаров «Агенты Тишины
  Миян» (`system.band` = miyanAgents; `freeCellAllowed`); у остальных ячейки всегда платные, старый флаг `free`
  не учитывается (`effectiveCells`).

---

## 28. Разбор «Разобрать» #530 (01.10.2026): что появилось

Точечно — чтобы не искать заново:

- **Урон в Характеристики:** надбавки Генетического Угасания/Нестабильного
  Генома — одна функция `rules/char-damage-bonus.mjs` (её зовут
  `applyCharDamage`, Импровизированная Руна, Прижигание).
- **Падение:** кнопка урона `combat/fall-damage.mjs` (броня игнорируется,
  T.b поглощает, Лежачий); Двусоставный +5×X на Группирование —
  `rules/digitigrade.mjs`.
- **Лечение:** Hardy → `rules/healing-clock.mjs::healLevel` (для лечения всегда
  «лёгкое»).
- **Очки Бесчестия:** запреты Покровителя (Нургл — Переброс, Тзинч —
  Усиление) в меню карточки — `rules/patron-infamy.mjs`; +10 и переброс за
  Очко Чемпиона — `hooks.mjs::_attachFateContextMenu`.
- **Йигори:** Охотники на Ангелов раз в Раунд и переброс стаи —
  `combat/angel-hunters.mjs` (+ `rules/roll-mods.mjs::registerRerollLimiter`);
  регенерация частей тела — `combat/limb-regen.mjs`, `rules/limb-loss.mjs`.
- **Скват/среда сцены:** радиация по Календарю —
  `combat/radiation-scene.mjs`, `rules/radiation-scene.mjs` (укрытие в окне
  «Окружение»); невесомость → предикат `weightlessScene`; Преимущество против
  яда — `rules/squat-traits.mjs::poisonResistReroll`.
- **Яды/наркотики:** недельный счётчик доз и тест Зависимости —
  `rules/drug-doses.mjs`, `sheets/tabs/drugs.mjs::weeklyDoseCheck`;
  комбинированный тест (Рекаф «Т+40/W+50», `addiction.testChar2`), частота
  приёма, штраф без дозы (`addiction.penaltyMods` → правила броска), урон «в
  начале периода» (Тиск/Сатрофин), тест на срыв –50 (+10 за период, раз за
  период, `rollBreakTest`) — `rules/drug-withdrawal.mjs`,
  `combat/drug-withdrawal.mjs` (часы `drugWithdrawal`), миграция копий
  `migrations/drug-addiction-fields.mjs`; яд клыков
  Наги кнопкой — `apps/naga-traits.mjs::injectFangVenom`; Toxic (X) —
  запись «Свойство атаки» с `apRating:"rating"`.
- **Субрасы Зверолюда:** Кхорнгор/Мясник/Плакальщик —
  `combat/beastman-subrace.mjs`; Взрывное Действие Сплайса —
  `combat/explosive-action.mjs`.
- **Приёмы:** +1 Успех от Боя Один На Один/Искусного в Захвате и приёмах —
  `combat/extra-successes.mjs`.
- **Огрин:** выход из ауры Дискорданта снимает Ступор —
  `combat/bone-head.mjs::onDiscordantFieldLeft`.
- **Создание персонажа:** Скакун Дикаря из Бестиария —
  `apps/mount-grant.mjs` (Редкость в `flags.warhammer-dbc.mountRarity`).

---

## Инфраструктура и UI-оболочка (не механика, но полезно знать, что есть)

Не несёт игровой логики сама по себе — рендер, хелперы, общие пикеры.
Перечислено, чтобы не искать заново, когда вопрос про интерфейс, а не про
правило:

- Листы: `sheets/{context-menu,picker-ui,v2-helpers,structural-sheet,
  item-sheet,item-picker,gear-picker,gear-mod-picker,active-effect-config}.
  mjs`.
- Прочее: `apps/{pack-doc-cache,pack-locks,scene-controls-guard,hud,
  token-variants,stat-log,temp-modifier,faction-cache}.mjs`,
  `rules/{merge-abilities,name-generator,name-generator-helpers}.mjs`,
  `constants/{item-icons,craft-icons,roll-icons,tech-icons,veil-icons,fonts,
  name-lists,name-gen,library-packs,items}.mjs`.
- Мировые миграции: `module/migrations/*.mjs`, гейты — в `warhammer-dbc.mjs`
  (`Hooks.once("ready")`). Проход по несвязанным токенам и гейт с отдельным
  ключом версии под него — `migrations/unlinked-tokens.mjs`
  (`runMigrationGate`, `deltaOwnedItems`, wdbc-gbd3).
- Сборка/извлечение компендиумов: `tools/pack.mjs`, `tools/unpack.mjs`;
  отметка сверки с отпечатками баз и исходников — `tools/pack-stamp.mjs`,
  `tools/pack-fingerprint.mjs` (wdbc-1c10, wdbc-6dps).
- `module/data/item/infoguard.mjs`, `_legacy-char-bonus.mjs` — не
  TypeDataModel, общие миксины схем (счётчик Инфограждения; миграция пары
  `charBonusStat/charBonusValue`).
