// module/constants/capabilities.mjs
//
// Имена возможностей, которые раздаёт запись Конструктора «Возможность»
// (kind:"capability" → эффект grantFlag) и спрашивает hasRuleFlag().
//
// Реестр нужен ровно по одной причине: имя — это договор между данными и кодом,
// и разойтись они могут молча. Запись с опечаткой в имени не сломается, она
// просто ничего не даст, а искать такое приходится днями (та же беда, что с
// ключами эффектов — см. module/constants/effect-keys.mjs).
//
// `reader` — где имя читают. Пустой означает, что читателя ещё нет: возможность
// объявлена данными и видна на листе, но в расчёт пока не входит. Это честнее,
// чем притворяться, будто она работает, и честнее, чем не заводить её вовсе:
// текст способности уже лежит правильно, останется дописать чтение.

import { CHARACTERISTICS } from "./characteristics.mjs";

export const CAPABILITIES = {
  // ── Мастерская Крафта: Исследования (Стремление «Инновация») ────────────────
  "craft.researchBonus": {
    label: "+10 на тесты Исследований в Мастерской Крафта: каждая смена проекта-Исследования идёт с Пределом на 10 выше (Инновация, стр. 22). С (wdbc-research-journal) у Исследования есть отдельная механика (module/rules/research-findings.mjs — предмет-находка/Журнал Исследований на крафтере), но привязка бонуса Инновации к НАВЫКУ вне Мастерской остаётся открытым вопросом Sahara 10-cf72 — бонус по-прежнему живёт только в Мастерской Крафта",
    source: "Стремление (Мотивация): Инновация / Innovation (корбук стр. 22)",
    reader: "module/rules/craft-advantage.mjs researchBonus() — module/apps/craft-workshop.mjs _rollShift"
  },
  // ── Создание персонажа: штраф к пулу Очков Снаряжения ───────────────────────
  "creation.equipPointsPenalty": {
    label: "Растраты: −1 Inf.b в расчёте стартового снаряжения — Очки Снаряжения (стр. 24) считаются от Inf.b на 1 меньше (не ниже 0)",
    source: "Стремление (Позор): Растраты / Squandering (корбук стр. 22)",
    reader: "module/rules/equip-shop.mjs equipPointsInfBonus() — module/apps/character-wizard.mjs _equipShopContext()"
  },
  // ── Встроенный ретинальный дисплей (task-1a59, решение владельца 02.10.2026) ──
  // Метка ПРЕДМЕТА, а не актора: читают её через itemHasKey (rules/item-marker.mjs),
  // активность предмета (надета броня, установлен имплант) спрашивается отдельно.
  "device.retinalDisplay": {
    label: "Встроенный ретинальный дисплей: засчитывается требованию «ретинальный дисплей» у прицелов (Целеуказатель, Омни-Прицел) вместо отдельного предмета",
    source: "Силовая броня Астартес (кроме Мк V) и смертных (Лёгкая, Саббат, обычная, Драконья Чешуя; не Врантин — у неё свои правила, дисплей не назван), броня Стража/Пустотная/Аспектная (Эльдар), Кабалитская/Призрачная/Латы Инкуба/Психокостяной Костюм (Друкхари), Маска Шпиона, Анимус Спекулюм, Всевидящее Око",
    reader: "module/combat/weapon-mods.mjs modWornRequirementMet() (RETINAL_DISPLAY_CAPABILITY)"
  },
  // ── Иммунитет к свойствам оружия (wdbc-plsf) ────────────────────────────
  // Восемь свойств из ревизии Мутаций/Даров: Corrosive/Crippling/Flame
  // (Burning)/Toxic/Piercing/Haywire/Shocking/Snare. Ключ — сам ключ свойства
  // из module/constants/weapon-properties.mjs (не название состояния — Flame
  // накладывает "burning", Toxic — "poisoned" и т.д., но иммунитет проверяется
  // по свойству-источнику, не по состоянию: другие пути наложить то же
  // состояние этим иммунитетом не гасятся).
  "weaponPropertyImmunity.flame": {
    label: "Иммунитет к свойству оружия Flame (не загорается)",
    source: "Мутация: Burning Body / Shield of Purity (Общие мутации)",
    reader: "module/combat/weapon-properties.mjs hasWeaponPropertyImmunity() — hooks.mjs _applyWeaponPropEffect (кнопка condition:\"burning\")"
  },
  "damageResistance.subtype.flame": {
    label: "Сопротивление к E(Fl) урону: урон этого подвида после Поглощения вдвое (окр.▲)",
    source: "Мутация: Blood Replacement / Замена Крови, субмутация 8 «Магма» — 597-r6",
    reader: "module/combat/damage.mjs applyDamageToActor (damageResistance.subtype.*)"
  },
  "damageResistance.subtype.electrical": {
    label: "Сопротивление к E(El) урону: урон этого подвида после Поглощения вдвое (окр.▲) — книги числом «сопротивление» не задают, принято как у Магмы Замены Крови (Электродуга, wdbc-3hgd0)",
    source: "Имплант: Electric Arc / Электродуга (Друкхари)",
    reader: "module/combat/damage.mjs applyDamageToActor (damageResistance.subtype.*)"
  },
  "implant.electricArc.regeneration": {
    label: "Электрическая регенерация (Электродуга Best.Q, wdbc-3hgd0): после попадания E(El), нанёсшего урон, — +1d10 Ран; раз в час полное исцеление от мощного источника тока — кнопка на импланте",
    source: "Имплант: Electric Arc / Электродуга (Друкхари), Best.Q",
    reader: "module/combat/damage.mjs applyDamageToActor (ELECTRIC_REGENERATION); кнопка — kind:script на импланте"
  },
  "damageImmunity.warpWeapon": {
    label: "Попадания оружия со свойством Warp Weapon не причиняют вреда (Странная Неуязвимость, субмутация 9 «Марионетка», wdbc-1rno.24)",
    source: "Мутация: Strange Invulnerability, субмутация 9 (Общие мутации)",
    reader: "module/combat/damage.mjs applyDamageToActor (warpSoak)"
  },
  "soulBurnImmunity": {
    label: "Выжигание Души бесполезно — встречный тест не бросается (Странная Неуязвимость, субмутация 9 «Марионетка», wdbc-1rno.24)",
    source: "Мутация: Strange Invulnerability, субмутация 9 (Общие мутации)",
    reader: "module/hooks.mjs _executeSoulBurn"
  },
  "attack.antiAim": {
    label: "Атаки с Прицеливанием (Полу-/Полным) по носителю автоматически промахиваются — галочка-автопровал окна атаки, отмечена сама, если стрелок прицелился (Странная Неуязвимость, субмутация 11 «Антиприцел», wdbc-1rno.24). Избирательная атака без Прицеливания не считается — вопрос владельцу.",
    source: "Мутация: Strange Invulnerability, субмутация 11 (Общие мутации)",
    reader: "module/sheets/attack/mods.mjs situationalMods"
  },
  "weaponPropertyImmunity.corrosiveBodyOnly": {
    label: "Иммунитет к Corrosive у самого персонажа, но НЕ у носимой им брони (Замена Крови, субмутация 10 «Кислота», wdbc-1rno.15): броня теряет AP как обычно, остаток рейтинга на тело не переходит",
    source: "Мутация: Blood Replacement, субмутация 10 (Общие мутации)",
    reader: "module/combat/damage.mjs applyDamageToActor (_applyCorrosive, bodyImmune)"
  },
  "weaponPropertyImmunity.corrosive": {
    label: "Иммунитет к свойству оружия Corrosive (не теряет AP брони)",
    source: "Мутация: Shield of Purity (Общие мутации)",
    reader: "module/combat/weapon-properties.mjs hasWeaponPropertyImmunity() — combat/damage.mjs applyDamageToActor (_applyCorrosive)"
  },
  "weaponPropertyImmunity.blinding": {
    label: "Иммунитет к свойству оружия Blinding (вспышка не ослепляет)",
    source: "Blood Replacement / Замена Крови (субмутация «зеркальная кровь»)",
    reader: "module/combat/weapon-properties.mjs hasWeaponPropertyImmunity() — тем же путём, что соседние weaponPropertyImmunity.*"
  },
  "weaponPropertyImmunity.blindingVisor": {
    label: "Визор гасит яркие вспышки: иммунитет к свойству Blinding (Фото-Визор и Охотничий Визор Good.Q и Best.Q)",
    source: "Photo-Visor / Фото-Визор, Preysense Visor / Охотничий Визор",
    reader: "module/hooks.mjs::_applyWeaponPropEffect (visorImmune) через hasWeaponPropertyImmunity(actor, \"blindingVisor\") — отдельно от weaponPropertyImmunity.blinding, чтобы Поджигатель (голова) проходил мимо визора, но не мимо настоящего иммунитета"
  },
  "mutation.multipleEyes.pseudoNavigator": {
    label: "Псевдонавигатор: можно вести корабль через Варп при Навыке Navigate (Warp)",
    source: "Multiple Eyes / Множественные Глаза, субмутация 1",
    reader: "кода нет намеренно: навигация в Варпе в системе не смоделирована вовсе, признак нужен как метка на листе — играется мастером"
  },
  "mutation.warpTouched.quickToAnger": {
    label: "Вспыльчивость: субмутация «Затронутый Варпом» у последователя Кхорна",
    source: "Warp-Touched / Затронутый Варпом, субмутация 8 (гейт patronGod: khorne)",
    reader: "module/rules/quick-to-anger.mjs (QUICK_TO_ANGER_CAPABILITY)"
  },
  "mutation.warpTouched.rageFear": {
    label: "Страх Ярости: враг в Ярости считается источником Страха 3 — диалог теста Страха сам подставляет рейтинг не ниже 3, если выделен враг в Ярости (союзник по диспозиции токенов — не враг; свой Страх 4 не понижается). «Не может игнорировать этот Страх» (решение владельца 02.10.2026): у врага в Ярости диалог сам отмечает «Нельзя игнорировать» (без выделенного врага — галочку ставят руками), и тест снимает всё, что книга зовёт игнорированием Страха, — память сцены (тест нужен, даже если в сцене уже был тест против Страха 3+), автоуспех Важного по Infamy или своему Страху, Стальное Сердце (рейтинг не снижается на 1); карточка пишет, что отменено. Иммунитет к Страху (fear.immune, Саркофаг) и вычет Infamy из броска Шока остаются",
    source: "Warp-Touched / Затронутый Варпом, субмутация 1 (wdbc-1rno.26)",
    reader: "module/sheets/tabs/disorders.mjs::fearDialogDefaults/openFearDialog + module/rules/warp-touched.mjs::rageFearRating/isRageFearSource + module/rules/fear-ignore.mjs::fearIgnore (module/combat/fear.mjs::_executeFearRoll, properties.unignorable)"
  },
  "mutation.warpTouched.healMistrust": {
    label: "Недоверие к Лечению: после лечения Ран другим персонажем — −10 на все тесты, кроме тестов T, на 1 час игрового времени (сам, без галочки). Считается лечением от другого: Первая Помощь и Мед. уход из окна Лечения, где медик — не сам пациент, и медикамент, вколотый другим. Отдых/Постельный режим/Пассивное без ухода — тело лечится само, не считается. По Календарю — период, в котором Раны восстановлены под успешным Мед. уходом медика (combat/healing-clock.mjs), час — от момента лечения. Также: оживление трупа Дыханием Жизни и Талантом «Реанимировать», касание Раковым Исцелением (выданный аблатив), скрипт предмета через healActor. Единая точка — combat/heal-target.mjs (решение владельца 24.10.2026). Самолечение (регенерация, Плод Исцеления, Сус-ан, Неутомимый Воин, Исцеление Покровителя) не считается: лечащий — сам пациент. Не засекает: лечение Состояний без восстановления Ран (остановить кровотечение, вправить конечность, прижечь, вылечить болезнь) — книга лечением в этом смысле не определяет",
    source: "Warp-Touched / Затронутый Варпом, субмутация 10 (wdbc-1rno.26)",
    reader: "module/combat/heal-target.mjs::noteWoundsRestored/healActor → module/combat/warp-touched.mjs::noteHealingFromOther (sheets/tabs/healing.mjs::applyHealing, sheets/tabs/drugs.mjs::applyDrug, combat/healing-clock.mjs::healingClock, apps/breath-of-life.mjs::useBreathOfLife, combat/reanimate.mjs::runReanimate, apps/cancerous-healing.mjs::applyCancerousHealingEffect, apps/item-script.mjs healActor) + module/rules/warp-touched.mjs::healMistrustRules (источник реестра warpTouchedHealMistrust, rules/sources.mjs)"
  },
  "weaponPropertyImmunity.crippling": {
    label: "Иммунитет к свойству оружия Crippling (не получает рану с шипами)",
    source: "не выдана ни одним предметом пака на 30.08.2026 — заведена про запас",
    reader: "module/combat/weapon-properties.mjs hasWeaponPropertyImmunity() — combat/damage.mjs applyDamageToActor (_applyCrippling)"
  },
  "weaponPropertyImmunity.piercing": {
    label: "Иммунитет к свойству оружия Piercing (снаряд не застревает в ране)",
    source: "не выдана ни одним предметом пака на 30.08.2026 — заведена про запас",
    reader: "module/combat/weapon-properties.mjs hasWeaponPropertyImmunity() — combat/damage.mjs applyDamageToActor (_applyPiercing)"
  },
  "weaponPropertyImmunity.haywire": {
    label: "Иммунитет к свойству оружия Haywire (не подвержен ЭМИ-полю)",
    source: "не выдана ни одним предметом пака на 30.08.2026 — заведена про запас",
    reader: "module/combat/weapon-properties.mjs hasWeaponPropertyImmunity() — combat/damage.mjs applyDamageToActor (_applyHaywire)"
  },
  "weaponPropertyImmunity.toxic": {
    label: "Иммунитет к свойству оружия Toxic (не травится)",
    source: "не выдана ни одним предметом пака на 30.08.2026 — заведена про запас",
    reader: "module/combat/weapon-properties.mjs hasWeaponPropertyImmunity() — hooks.mjs _applyWeaponPropEffect (кнопка condition:\"poisoned\")"
  },
  "weaponPropertyImmunity.shocking": {
    label: "Иммунитет к свойству оружия Shocking (не оглушается)",
    source: "Electric Arc / Электродуга (биоимплант Друкхари, wdbc-rmrm9). Дар Кхорна Purity of Wrath даёт похожий эффект, но только в Ярости — см. weaponPropertyImmunityInRage.shocking",
    reader: "module/combat/weapon-properties.mjs hasWeaponPropertyImmunity() — hooks.mjs _applyWeaponPropEffect (кнопка condition:\"stunned\")"
  },
  "weaponPropertyImmunity.snare": {
    label: "Иммунитет к свойству оружия Snare (не обездвиживается)",
    source: "Трейт: Amorphous / Аморфный (запись Конструктора в паке, dbc-114, 13.11.2026); ранее заведена про запас (см. weaponPropertyImmunityInRage.snare)",
    reader: "module/combat/weapon-properties.mjs hasWeaponPropertyImmunity() — hooks.mjs _applyWeaponPropEffect (кнопка condition:\"pinned\")"
  },
  // Deflagrate/Melta (wdbc-nquc, книга стр. 231, Керамит): гасят конкретную
  // числовую надбавку свойства, а не всё попадание — та же семантика, что у
  // восьми записей выше (Corrosive и т.д. тоже не отменяют базовый урон).
  // Оба свойства запекаются В САМ БРОСОК АТАКИ (combat/attack.mjs), не в
  // отдельном "rating"-поле, применяемом позже в damage.mjs — поэтому и
  // читаются там же, до того как доп. кубик Выгорания брошен/Пробитие Мельты
  // удвоено, а не в applyDamageToActor, как Corrosive/Piercing/Crippling/
  // Haywire.
  "weaponPropertyImmunity.deflagrate": {
    label: "Иммунитет к свойству оружия Deflagrate (нет доп. энерг. урона Выгорания)",
    source: "Керамит (модификация брони «Укрепление», DoomBC IV. Арсенал, стр. 231)",
    reader: "module/combat/weapon-properties.mjs hasWeaponPropertyImmunity() — combat/attack.mjs (доп. кубик Выгорания на 7-10 куба урона)"
  },
  "weaponPropertyImmunity.melta": {
    label: "Иммунитет к свойству оружия Melta (Пробитие не удваивается в упор)",
    source: "Керамит (модификация брони «Укрепление», DoomBC IV. Арсенал, стр. 231)",
    reader: "module/combat/weapon-properties.mjs hasWeaponPropertyImmunity() — combat/attack.mjs (attackPenetration, удвоение от meltaShort)"
  },
  // ── Иммунитет к свойствам оружия ТОЛЬКО в Ярости (wdbc-plsf) ────────────
  // Второе пространство имён: hasWeaponPropertyImmunity() принимает его лишь
  // когда system.inRage === true (простой тумблер — стойка/база принцип,
  // tab-combat.hbs). Единственный известный источник на 30.08.2026 — Дар
  // Кхорна Purity of Wrath.
  "weaponPropertyImmunityInRage.crippling": {
    label: "В Ярости: иммунитет к свойству оружия Crippling",
    source: "Дар Кхорн (Purity of Wrath)",
    reader: "module/combat/weapon-properties.mjs hasWeaponPropertyImmunity() — condition system.inRage"
  },
  "weaponPropertyImmunityInRage.piercing": {
    label: "В Ярости: иммунитет к свойству оружия Piercing",
    source: "Дар Кхорн (Purity of Wrath)",
    reader: "module/combat/weapon-properties.mjs hasWeaponPropertyImmunity() — condition system.inRage"
  },
  "weaponPropertyImmunityInRage.haywire": {
    label: "В Ярости: иммунитет к свойству оружия Haywire",
    source: "Дар Кхорн (Purity of Wrath)",
    reader: "module/combat/weapon-properties.mjs hasWeaponPropertyImmunity() — condition system.inRage"
  },
  "weaponPropertyImmunityInRage.shocking": {
    label: "В Ярости: иммунитет к свойству оружия Shocking",
    source: "Дар Кхорн (Purity of Wrath)",
    reader: "module/combat/weapon-properties.mjs hasWeaponPropertyImmunity() — condition system.inRage"
  },
  "weaponPropertyImmunityInRage.snare": {
    label: "В Ярости: иммунитет к свойству оружия Snare",
    source: "Дар Кхорн (Purity of Wrath)",
    reader: "module/combat/weapon-properties.mjs hasWeaponPropertyImmunity() — condition system.inRage"
  },
  // ── Полный иммунитет к урону по свойству/категории атаки (wdbc-1rno) ────
  // В отличие от восьми weaponPropertyImmunity.* выше (гасят только ПОБОЧНЫЙ
  // эффект попадания — горит/травится/оглушается/теряет AP, сам урон всё
  // равно проходит), эти пять гасят урон целиком: combat/damage.mjs
  // возвращается из applyDamageToActor до расчёта поглощения, попадание не
  // причиняет ничего. Единственный источник на 11.09.2026 — Strange
  // Invulnerability/Странная Неуязвимость (Общие мутации), 4 из 12
  // субмутаций. weaponPropertyImmunity.blast/.spray переиспользуют namespace
  // и генерик-ридер восьми старых ключей (это те же свойства оружия из
  // module/constants/weapon-properties.mjs), но подключены к НОВОМУ гейту
  // полного урона — держать в голове разницу семантики при чтении label.
  "weaponPropertyImmunity.blast": {
    label: "Полный иммунитет к урону от попаданий со свойством Blast (не только эффект)",
    source: "Мутация: Strange Invulnerability / Странная Неуязвимость, субмутация 2 «Око Бури»",
    reader: "module/combat/weapon-properties.mjs hasWeaponPropertyImmunity() — combat/damage.mjs applyDamageToActor, ранний return по damageData.blast"
  },
  "weaponPropertyImmunity.spray": {
    label: "Полный иммунитет к урону от попаданий со свойством Spray (не только эффект)",
    source: "Мутация: Strange Invulnerability / Странная Неуязвимость, субмутация 2 «Око Бури»",
    reader: "module/combat/weapon-properties.mjs hasWeaponPropertyImmunity() — combat/damage.mjs applyDamageToActor, ранний return по damageData.spray"
  },
  "damageImmunity.meleeImpact": {
    label: "Полный иммунитет к урону от рукопашного оружия, наносящего I (Ударный) Dmg",
    source: "Мутация: Strange Invulnerability / Странная Неуязвимость, субмутация 3 «Упругий» (книга: «тупого рукопашного оружия» — в системе тупое/дробящее оружие всегда несёт damageType impact)",
    reader: "module/combat/damage.mjs applyDamageToActor — ранний return по melee && damageType===\"impact\""
  },
  "damageImmunity.meleeRending": {
    label: "Полный иммунитет к урону от рукопашного оружия, наносящего R (Режущий) Dmg",
    source: "Мутация: Strange Invulnerability / Странная Неуязвимость, субмутация 5 «Текучая Плоть» (книга: «клинкового рукопашного оружия» — клинки в системе несут damageType rending)",
    reader: "module/combat/damage.mjs applyDamageToActor — ранний return по melee && damageType===\"rending\""
  },
  "damageImmunity.rangedImpact": {
    label: "Полный иммунитет к урону от стрелкового оружия, наносящего I (Ударный) Dmg",
    source: "Мутация: Strange Invulnerability / Странная Неуязвимость, субмутация 4 «Пуленепробиваемый»",
    reader: "module/combat/damage.mjs applyDamageToActor — ранний return по !melee && damageType===\"impact\""
  },
  // ── Иммунитет по подвиду урона (wdbc-q0q8) ───────────────────────────────
  // Подвиды в скобках книги — I(Cr)/X(Fr)/E(El)/E(Fl)/E(Ls)/C(Tx). Один
  // читатель на все шесть (damage.mjs собирает ключ из damageSubtype атаки,
  // не хардкодит), поэтому здесь достаточно одной записи реестра — конкретный
  // предмет подставляет свой ключ подвида в capabilityKey Конструктора. Ни
  // один предмет пака не выдаёт их на 11.09.2026 (инфраструктура заведена
  // раньше контента) — ближайший кандидат по находке тикета: Живое Зеркало
  // (Мутации, wdbc-1rno) сейчас держит только текстовую/capability-заглушку.
  "damageImmunity.subtype.crushing": {
    label: "Полный иммунитет к урону подвида I(Cr) Дробящий",
    source: "не выдана ни одним предметом пака на 11.09.2026 — заведена про запас",
    reader: "module/combat/damage.mjs applyDamageToActor — ранний return по damageSubtype"
  },
  "damageImmunity.subtype.fragmentation": {
    label: "Полный иммунитет к урону подвида X(Fr) Осколочный",
    source: "не выдана ни одним предметом пака на 11.09.2026 — заведена про запас",
    reader: "module/combat/damage.mjs applyDamageToActor — ранний return по damageSubtype"
  },
  "damageImmunity.subtype.electrical": {
    label: "Полный иммунитет к урону подвида E(El) Электрический",
    source: "не выдана ни одним предметом пака на 11.09.2026 — заведена про запас",
    reader: "module/combat/damage.mjs applyDamageToActor — ранний return по damageSubtype"
  },
  "damageImmunity.subtype.flame": {
    label: "Полный иммунитет к урону подвида E(Fl) Огненный",
    source: "Имплант Bio-Smelter / Био-Плавильня (Друкхари, Гемункульские) — только на Best.Q (when.quality, wdbc-9k2q), подключено контентным проходом wdbc-q0q8 11.09.2026",
    reader: "module/combat/damage.mjs applyDamageToActor — ранний return по damageSubtype"
  },
  "damageImmunity.subtype.laser": {
    label: "Полный иммунитет к урону подвида E(Ls) Лазерный",
    source: "Мутация: Living Mirror / Живое Зеркало (capabilityKey был «mutation.livingMirror», нечитаемая заглушка wdbc-1rno, переключён контентным проходом wdbc-q0q8 11.09.2026); психосила Umbral Form / Мрачная Форма (пока поддерживается, self-only); имплант Aelindrach Wings / Крылья Элиндраха (Друкхари) — оба подключены wdbc-lmd2 11.09.2026",
    reader: "module/combat/damage.mjs applyDamageToActor — ранний return по damageSubtype"
  },
  "damageImmunity.subtype.toxic": {
    label: "Полный иммунитет к урону подвида C(Tx) Токсический",
    source: "не выдана ни одним предметом пака на 11.09.2026 — заведена про запас",
    reader: "module/combat/damage.mjs applyDamageToActor — ранний return по damageSubtype"
  },
  // ── Модификации брони против Варп-Оружия (wdbc-sg57) ────────────────────
  "armor.apVsWarpFull": {
    label: "AP брони этой локации целиком (не игнорируется) против Варп-Оружия",
    source: "Модификации брони «Гексаграмматические Печати» / «Руническая Кольчуга»",
    reader: "module/combat/damage.mjs — ветка warpSoak в applyDamageToActor, armorAP = absorption[loc] целиком"
  },
  // ── Регенерация аблативных пулов (wdbc-dnoj) ──────────────────────────────
  "armour.fleshmetalRegen": {
    label: "+1 аблативная Рана и +1 Ablative-брони в час, до их максимума",
    source: "Модификация брони «Укрепление Плотеметаллом»: «+1 аблативная Рана/час и " +
            "Ablative-броня +1/час (не ломается при 0)». Верхнего предела книга не " +
            "называет — потолком выбран стартовый максимум пула (решение владельца " +
            "07.09.2026), иначе за сутки простоя набегало бы +24 и дальше без конца.",
    reader: "module/rules/fleshmetal-regen.mjs — planFleshmetalRegen; зовётся из " +
            "хука updateWorldTime в module/hooks.mjs"
  },
  // ── Крайне миролюбив (wdbc-gzuf) ──────────────────────────────────────────
  "pacifism.requiresAttackToRage": {
    label: "Не может войти в Ярость, пока не атакован в этом бою — иначе тест Воли−20 или отказ",
    source: "Раса: Серый Человек (Oteshii)",
    reader: "module/combat/damage.mjs (флаг «атакован»), warhammer-dbc.mjs (гейт на system.inRage), module/combat/pacifism.mjs (тест/карточки)"
  },
  // ── Всегда «Связанный» по трейту Psyker (wdbc-gzuf) ──────────────────────
  "psyker.alwaysBound": {
    label: "Независимо от обстоятельств всегда считается «Связанным» (system.psyker.class)",
    source: "Раса: Серый Человек (Oteshii)",
    reader: "module/rules/character.mjs — prepareCharacterDerived(), блок system.psyker, пересчитывается каждый цикл"
  },
  // ── Природа психосилы «Древнее Мастерство» у всех рас Аэльдари (wdbc-l07y) ──
  "psyker.ancientMastery": {
    label: "Природа психосилы всегда «Древнее Мастерство» (независимо от system.psyker.class)",
    source: "Расы группы «Аэльдари»: Экзодит/Друкхари/Азуриане/Арлекин/Иннари/Полуэльдар",
    reader: "module/sheets/tabs/psychic.mjs — showManifestDialog(), isEldar/nature"
  },
  // ── Иммунитет к Грозному Воплю у посвящённых Слаанеш (wdbc-l07y) ─────────
  "dreadWail.immune": {
    label: "Иммунитет к звуковой волне Грозного Вопля",
    source: "Покровительство: Слаанеш (system.patronGod)",
    reader: "module/combat/dread-wail.mjs — applyDreadWailWave(), фильтр целей в радиусе"
  },
  // ── Иммунитет к физическим мутациям (wdbc-gzuf) ──────────────────────────
  "mutation.darkSoulFear": {
    label: "Тёмная Душа: рейтинг Страха 1 или +1 к имеющемуся, до максимума 4 (после всех источников Страха; Страх выше 4 не снижает)",
    source: "Мутация «Тёмная Душа» (Core, таблица мутаций 28–29)",
    reader: "module/documents/actor.mjs::prepareData → module/rules/fear-bonus.mjs::fearWithBonus (core-10 п.9)"
  },
  // ── Чудеса Веры (стр. 439, «Император Хранит»; пачка 10 сверки core) ────
  "faith.miracles": {
    label: "Способен манифестировать Чудеса Веры: иммунен к мутациям; на Порче 100 — тест W+0",
    source: "Выдаётся Конструктором (grantFlag); контент Чудес Веры — книга Сестёр Битвы",
    reader: "module/combat/corruption-thresholds.mjs onCorruptionUpdate()/postCor100Card()"
  },
  "mutation.physicalImmune": {
    label: "Не получает физических мутаций (таблица «Общие мутации» недоступна; Дары Богов — доступны)",
    source: "Раса: Серый Человек (Oteshii)",
    reader: "module/sheets/tabs/mutations.mjs rollMutationOrGift()/openMutationPicker(), module/sheets/actor-sheet.mjs onMutgiftAdd() (Shift-путь)"
  },
  // ── «Считает Cor как Безумие» (wdbc-gzuf) ────────────────────────────────
  "corruption.redirectsToMadness": {
    label: "Любое изменение Порчи (рост и снижение) уходит в Безумие вместо Порчи",
    source: "Раса: Серый Человек (Oteshii)",
    reader: "warhammer-dbc.mjs — Hooks.on(\"preUpdateActor\") перехватывает system.corruption.value"
  },
  // ── Пустота Парии / поле Дискорданта (сверка главы I, 26.09.2026) ───────────
  "pariah.void": {
    label: "В Пустоте Парии: психосилы (кроме Непрямых) развеиваются, нельзя тратить Бесчестие/Судьбу и получать Порчу, сверхъестественные мутации гаснут, псайкеры −бPR×3, демоны −30; успешная Мораль перебрасывается (кроме Парий), псайкеры/демоны без автоуспехов Морали, демоны — Нестабильность каждый Ход с −W Парии, ритуалы обрываются (task-1452)",
    source: "Черта-метка «В Пустоте Парии» (выдаёт аура Парии)",
    reader: "module/rules/null-zones.mjs (inPariahVoid) — sheets/tabs/psychic.mjs, hooks.mjs, combat/damage.mjs, apps/infamy-points.mjs, sheets/tabs/death.mjs, warhammer-dbc.mjs, apps/mechanics.mjs::syncNullZoneSuppression, rules/morale-test.mjs + combat/fear.mjs (rules/pariah-morale.mjs), rules/morale-auto.mjs, combat/warp-instability.mjs, apps/ritual-cast.mjs::castRitual"
  },
  "pariah.self": {
    label: "Сам Пария: Cor не выше 0 (и без токена на сцене)",
    source: "Черта Pariah / Пария",
    reader: "module/rules/null-zones.mjs::corruptionInVoid (preUpdateActor в warhammer-dbc.mjs)"
  },
  // ── Рубрикант (Голем Рубрики, Sahara 12-dbc-114-0075) ─────────────────────
  "corruption.immune": {
    label: "Не получает Порчу: любой прирост Cor отменяется (снижение проходит)",
    source: "Черта Rubricae / Рубрикант",
    reader: "module/rules/rubricae.mjs::corruptionWithImmunity (preUpdateActor в warhammer-dbc.mjs)"
  },
  "zombie.halfChars": {
    label: "Все Характеристики вдвое (окр. ▲)",
    source: "Черты Plague Zombie / Чумной Зомби, Fidae Zombie / Зомби Штамма Фидаэ (Основная книга, «Болезни» стр. 471)",
    reader: "module/rules/plague-zombie.mjs::zombieHalfChars → module/rules/character.mjs"
  },
  "zombie.noSkills": {
    label: "Теряет все Навыки (как неизученные)",
    source: "Черты Plague Zombie / Чумной Зомби, Fidae Zombie / Зомби Штамма Фидаэ",
    reader: "module/rules/plague-zombie.mjs::zombieNoSkills → module/rules/character.mjs"
  },
  "zombie.weaponTalentsOnly": {
    label: "Таланты гаснут, кроме оружейных тренировок",
    source: "Черта Plague Zombie / Чумной Зомби",
    reader: "module/rules/plague-zombie.mjs::zombieTalentSuppressed → module/apps/effects.mjs::isItemActive"
  },
  "zombie.noTalents": {
    label: "Все Таланты гаснут",
    source: "Черта Fidae Zombie / Зомби Штамма Фидаэ",
    reader: "module/rules/plague-zombie.mjs::zombieTalentSuppressed → module/apps/effects.mjs::isItemActive"
  },
  "movement.noRun": {
    label: "Не может совершать Бег",
    source: "Черта Rubricae / Рубрикант",
    reader: "module/combat/movement-actions.mjs::declareRun"
  },
  "death.crumbleBelowZero": {
    label: "Раны ниже 0 — рассыпается (метка «погиб») вместо Критических Эффектов",
    source: "Черта Rubricae / Рубрикант",
    reader: "module/combat/damage.mjs (ветка Роя/Рубриканта после applyWoundLoss), module/rules/rubricae.mjs::crumblesOnWoundLoss"
  },
  "discordant.field": {
    label: "В Поле Дискорданта: электрическое стрелковое не стреляет, рукопашное — выключено, электронные импланты отключены, техночудеса по цели в поле — Критический Провал; механика клинит через 1d5+1 Ходов, силовая броня отключена (включается при выходе), биоорганы — T+0 каждые 10 мин с отторжением, медицина −10…−60 галочкой; Наследие и демоническое оружие поле не берёт (task-be12)",
    source: "Черта-метка «В Поле Дискорданта» (выдаёт аура Дискорданта)",
    reader: "module/rules/null-zones.mjs (inDiscordantField) — sheets/attack-dialog.mjs, combat/attack.mjs, sheets/tabs/tech.mjs, apps/mechanics.mjs::syncNullZoneSuppression, combat/discordant-field.mjs (хуки входа/выхода, начала Хода, хода времени — module/hooks.mjs), rules/library/null-zones.mjs (медицина)"
  },
  // ── Зверолюд и его субрасы (сверка главы I, 28.09.2026) ─────────────────────
  "order.rejectsBionics": {
    label: "Каждая установленная бионика/кибернетика — −5 T и −2 к максимуму Ран",
    source: "Aversion to Order / Отвращение к Порядку (нет у Шамана с Символом Власти)",
    reader: "module/rules/character.mjs prepareCharacterDerived() — rules/aversion-to-order.mjs::rejectedImplants, T.total и wounds.effectiveMax"
  },
  "order.noBriefing": {
    label: "Не получает бонусов от предбоевых брифингов",
    source: "Aversion to Order / Отвращение к Порядку",
    reader: "module/rules/command-effects.mjs commandRulesFor() — Короткая Команда по Брифингу пропускается"
  },
  "order.noFormationTalents": {
    label: "Не может брать и использовать Таланты Combat Formation и Iron Discipline",
    source: "Aversion to Order / Отвращение к Порядку",
    reader: "module/sheets/item-picker.mjs talentRowLock() — замок на строке Таланта в пикере"
  },
  "mutation.singleDie": {
    label: "Всегда один кубик на мутации и субмутации (без второго броска Неделимого)",
    source: "Stepchildren of the Gods / Пасынки Богов",
    reader: "module/sheets/tabs/mutations.mjs rollMutationOrGift() + module/apps/submutations.mjs rollSubmutation()"
  },
  "talents.beastmanSubrace": {
    label: "Доступна папка Талантов «Субрасы Зверолюдов» (какой Талант чей — Требование «Субраса …»)",
    source: "Субрасы Зверолюда: Слаангор, Пестигор, Кхорнгор, Тзаангор",
    reader: "module/sheets/item-picker.mjs — talentGroupLock"
  },
  "patron.locked.khorne": {
    label: "Не может потерять покровительство Кхорна",
    source: "Субраса Кхорнгор",
    reader: "warhammer-dbc.mjs — Hooks.on(\"preUpdateActor\") (module/rules/patron-lock.mjs::enforcedPatron) + module/apps/races.mjs::applySubrace"
  },
  "patron.locked.nurgle": {
    label: "Не может потерять покровительство Нургла",
    source: "Субраса Пестигор",
    reader: "warhammer-dbc.mjs — Hooks.on(\"preUpdateActor\") (module/rules/patron-lock.mjs::enforcedPatron) + module/apps/races.mjs::applySubrace"
  },
  "patron.locked.slaanesh": {
    label: "Не может потерять покровительство Слаанеш",
    source: "Субраса Слаангор",
    reader: "warhammer-dbc.mjs — Hooks.on(\"preUpdateActor\") (module/rules/patron-lock.mjs::enforcedPatron) + module/apps/races.mjs::applySubrace"
  },
  "patron.locked.tzeentch": {
    label: "Не может потерять покровительство Тзинча",
    source: "Субраса Тзаангор",
    reader: "warhammer-dbc.mjs — Hooks.on(\"preUpdateActor\") (module/rules/patron-lock.mjs::enforcedPatron) + module/apps/races.mjs::applySubrace"
  },
  // ── Избегание Орды как одиночной цели (wdbc-gzuf) ────────────────────────
  "horde.singleTargetImmune": {
    label: "Атаки Орды и «Троек» (Концентрация огня) — как атаки одиночного персонажа: можно Избегать, без бонусных кубиков урона; теряется при Размере 2+",
    source: "Раса: Серый Человек (Oteshii); Трейт The Quick and The Dead / Быстрые и Мёртвые",
    reader: "module/rules/horde-single-target.mjs — evadesHordeAsSingle(): combat/damage.mjs снимает magDiceBonus, hooks.mjs пускает Избегать попадание Орды, combat/attack.mjs гасит −20/+2 куба Концентрации огня"
  },
  // ── Бросок «с Преимуществом» на боевую Инициативу (wdbc-0tzr) ────────────
  // НЕ то же самое, что charRollAdvantage субрасы (module/rules/roll-advantage.mjs) —
  // тот про разовый бросок Мастера создания (Inf), этот про боевой трекер,
  // каждый бой заново.
  // Броски СКЛАДЫВАЮТСЯ: база 1 бросок, эта возможность даёт +2, «ещё один
  // бросок» ниже — +1. Книга Аэльдари: «эльдар бросает три раза; с Lightning
  // Reflexes — не три, а четыре» (module/rules/initiative.mjs::initiativeRolls).
  "combat.initiativeAdvantage": {
    label: "Инициатива в бою кидается трижды, берётся лучший результат",
    source: "Раса: Серый Человек (Oteshii); Черта «Эльдарское Тело» (Книга Аэльдари)",
    reader: "module/rules/initiative.mjs initiativeRolls() — число бросков; подмена кубика на kh в module/documents/combatant.mjs"
  },
  "combat.initiativeExtraRoll": {
    label: "Инициатива в бою кидается на один раз больше",
    source: "Талант «Молниеносные Рефлексы» (корбук стр. 62)",
    reader: "module/rules/initiative.mjs initiativeRolls() — число бросков; подмена кубика на kh в module/documents/combatant.mjs"
  },
  "combat.fastestHand": {
    label: "Самая Быстрая Рука: +WS.b/BS.b к Инициативе, пока в руках только ножи и/или пистолеты",
    source: "Талант «Самая Быстрая Рука» (корбук стр. 62)",
    reader: "module/rules/initiative.mjs fastestHandBonus() — надбавка входит в system.initiative"
  },
  // ── Роли ──────────────────────────────────────────────────────────────────
  "pilot.dreadnought": {
    label: "Заключён в саркофаг Дредноута",
    source: "Книга Машин, «Дредноуты» (стр. 57-58)",
    reader: "module/rules/sources.mjs — источник «dreadnought»; Требования Талантов Дредноутов"
  },

  // ── Папки пикера Талантов (talentGroupLock, wdbc-sauo) ──────────────────
  // Раньше — прямые сравнения race/legion/имени предмета в самом item-picker.mjs;
  // теперь папку отпирает возможность, а раздают её раса/легион/предмет своими
  // данными. talents.geneSeed была первым таким переводом (этап до wdbc-sauo) —
  // добавлена сюда задним числом вместе с остальными.
  "talents.geneSeed": {
    label: "Доступна папка Талантов «Геносемя»",
    source: "Раса: Астартес (module/rules/library/astartes.mjs, astartes.geneseed)",
    reader: "module/sheets/item-picker.mjs — talentGroupLock"
  },
  "talents.nightLords": {
    label: "Доступна папка Талантов «Повелители Ночи»",
    source: "Астартес с Геносеменем легиона VIII (module/rules/library/astartes.mjs, astartes.nightLords)",
    reader: "module/sheets/item-picker.mjs — talentGroupLock"
  },
  "talents.psyker": {
    label: "Доступны папки Талантов «Псайкер»/«Псайкана»",
    source: "Пси-Рейтинг больше 0, любая раса (module/rules/library/core.mjs, core.psyker)",
    reader: "module/sheets/item-picker.mjs — talentGroupLock"
  },
  "talents.exodite": {
    label: "Доступна папка Талантов Экзодитов",
    source: "Раса: Экзодит (module/rules/library/aeldari.mjs, EXODITE_RULES)",
    reader: "module/sheets/item-picker.mjs — talentGroupLock"
  },
  "talents.drukhari": {
    label: "Доступны папки Талантов «Друкхари»/«Таланты Боли»",
    source: "Раса: Друкхари и её субрасы (module/rules/library/aeldari.mjs, DRUKHARI_RULES)",
    reader: "module/sheets/item-picker.mjs — talentGroupLock"
  },
  "talents.azuriane": {
    label: "Доступна папка Талантов «Азуриани»",
    source: "Раса: Азуриане (module/rules/library/aeldari.mjs, AZURIANE_RULES)",
    reader: "module/sheets/item-picker.mjs — talentGroupLock"
  },
  "talents.harlequin": {
    label: "Доступна папка Талантов Арлекинов",
    source: "Раса: Арлекин (module/rules/library/aeldari.mjs, HARLEQUIN_RULES)",
    reader: "module/sheets/item-picker.mjs — talentGroupLock"
  },
  "talents.ynnari": {
    label: "Доступна папка Талантов «Иннари»",
    source: "Раса: Иннари (module/rules/library/aeldari.mjs, YNNARI_RULES)",
    reader: "module/sheets/item-picker.mjs — talentGroupLock"
  },
  "talents.navigatorGen": {
    label: "Доступна папка Талантов «Ген навигатора»",
    source: "Черта Navigator's Gen / Ген Навигатора (Mechanics самой Черты)",
    reader: "module/sheets/item-picker.mjs — talentGroupLock"
  },
  "talents.skitarii": {
    label: "Доступна папка Талантов «Скитарии»",
    source: "Установленный имплант Skitarii War Plate / Боевые Латы Скитарии (Mechanics импланта)",
    reader: "module/sheets/item-picker.mjs — talentGroupLock"
  },
  "talents.mechanicum": {
    label: "Доступна папка Талантов «Механикум»/«Техномистик»",
    source: "Черта Mechanicum Implants / Импланты Механикум (Mechanics самой Черты)",
    reader: "module/sheets/item-picker.mjs — talentGroupLock"
  },

  // ── Саркофаг Дредноута (Книга Машин, стр. 57) ─────────────────────────────
  // Пункты книги, которые не выражаются числом. Раздаются, пока актор назначен
  // пилотом; читатели — там, где книга их применяет.
  "sarcophagus.autoPassFear": {
    label: "Автоматически проходит тесты Страха, Подавления и Запугивания",
    source: "Саркофаг Дредноута (стр. 57)",
    reader: "module/combat/fear.mjs — _executeFearRoll (тест Страха) + module/combat/suppression.mjs — rollSuppressionTest/rollSuppressionRecovery (тест Подавления) + module/combat/intimidate.mjs — rollIntimidateContest (встречная проверка Запугивания: тест Морали цели). Все три из семи пунктов книги теперь подключены."
  },
  "sarcophagus.immuneBleedingFatigue": {
    label: "Иммунен к Кровотечению и Усталости",
    source: "Саркофаг Дредноута (стр. 57)",
    reader: "module/sheets/tabs/conditions.mjs::addFatigue (полный иммунитет к Усталости из любого источника) + module/combat/condition-ticks.mjs::processConditionTurnEnd (Кровотечение не наносит вреда)"
  },
  "sarcophagus.noPsychicPowers": {
    label: "Не может манифестировать и поддерживать психосилы",
    source: "Саркофаг Дредноута (стр. 57); снимается Матрицей Осирис",
    reader: "module/sheets/tabs/psychic.mjs::showManifestDialog (манифестация) + module/sheets/tabs/psychic.mjs::activatePsychicListeners (чекбокс поддержания) — блок снят, если на Дредноуте стоит module/rules/dreadnought.mjs::hasOsirisMatrix"
  },
  "sarcophagus.helpless": {
    label: "Без конечностей: Беспомощен, когда не подключён к машине",
    source: "Саркофаг Дредноута (стр. 57)",
    reader: "module/rules/character.mjs::sarcophagusHelplessNow (system.sarcophagusHelplessNow) + module/sheets/tabs/dreadnought-panel.mjs (предупреждение на листе) — состояние system.conditions.helpless не форсируется кодом (ни одно состояние в системе так не работает), ГМ накладывает вручную по этому предупреждению; system.sarcophagusInterred — персистентный маркер хирургического заключения, ставится один раз на панели"
  },
  "sarcophagus.noFoodWaterAir": {
    label: "Не нуждается в воде, еде и воздухе",
    source: "Саркофаг Дредноута (стр. 57)",
    reader: "module/rules/character.mjs — вкл vitalMods (Голод/Жажда обнуляются; своей механики «воздуха» в системе нет вовсе, нечего гейтить)"
  },
  "sarcophagus.autoWakeFromStun": {
    label: "Электрошок в конце Хода снимает Оглушение (кроме Галлюцинаций)",
    source: "Саркофаг Дредноута (стр. 57)",
    reader: "module/combat/condition-ticks.mjs::processConditionTurnEnd (снимает Оглушение целиком в конце Хода, кроме вызванного Галлюцинациями)"
  },
  "sarcophagus.autoSenses": {
    label: "Видит только авточувствами саркофага; лишён обоняния и вкуса",
    source: "Саркофаг Дредноута (стр. 57)",
    reader: "нечего гейтить: своей механики бонусов нюха/вкуса в системе нет вовсе (Taster/Дегустатор и Heightened Senses (Обоняние/Вкус) сами — текст без mechanics-хука)"
  },

  // ── Штрафы ────────────────────────────────────────────────────────────────
  "penalty.twoWeapon.off": {
    label: "Снимает штраф за бой несколькими руками",
    source: "Локус Быстроты (DoomBC — Хаос, стр. 29)",
    reader: "module/sheets/attack-dialog.mjs — галочка «Бой несколькими руками»"
  },
  "penalty.calledShot.head.reduce20": {
    label: "Избирательная атака в голову: штраф меньше на 20",
    source: "Локус Подношения (стр. 31)",
    reader: "module/sheets/attack-dialog.mjs — headPenalty в списке целей Избирательной атаки"
  },
  "calledShot.notMental": {
    label: "Избирательные атаки не считаются ментальными",
    source: "Локус Подношения (стр. 31)",
    // Нечего гейтить (сверено wdbc-smc, 31.08.2026): в системе вообще нет
    // правила «Ментальное действие блокируется в Ярости/опьянении», которое
    // эта возможность должна была бы снимать — grep по frenzy.mjs/
    // attack-dialog.mjs пуст. Появится базовое правило — тогда и читатель.
    reader: "ЗАКРЫТО БЕЗ РАБОТЫ (справка Аудита 04.12.2026, сверка кода 31.08): правила «ментальное действие блокируется» в системе нет — снимать нечего."
  },

  // ── Подмена характеристики ────────────────────────────────────────────────
  "charSwap.wp.forWsS": {
    label: "Можно бросать W вместо WS и/или S",
    source: "Локус Мутации (стр. 28, 32)",
    reader: "module/sheets/attack-dialog.mjs — подпись у пункта «W» в выборе характеристики"
  },
  "charSwap.fel.forWs": {
    label: "При Финте можно бросать Charm(Fel) вместо WS",
    source: "Отвлекающее, Оружие Наследия (wdbc-1rno.35, стр. 427-428)",
    reader: "module/combat/techniques.mjs::_showContestDialog (feintSwapWhy) — подпись у пункта «Fel» в окне Финта"
  },
  "charSwap.int.forWs": {
    label: "При Финте можно бросать Int вместо WS",
    source: "Отвлекающее, Оружие Наследия (wdbc-1rno.35, стр. 427-428)",
    reader: "module/combat/techniques.mjs::_showContestDialog (feintSwapWhy) — подпись у пункта «Int» в окне Финта"
  },

  // ── Действия и приёмы ─────────────────────────────────────────────────────
  "autoHit.melee.oncePerRound": {
    label: "Раз в Раунд рукопашная атака попадает автоматически с 1 Успехом (штраф −10 до след. Хода)",
    source: "Локус Неизбежности (стр. 30)",
    reader: "module/sheets/attack-dialog.mjs — showAttackDialog (галочка «Локус Неизбежности»), module/combat/attack.mjs (opts.fixedSuccessDeg), module/rules/sources.mjs (daemonInevitability — штраф −10), module/combat/action-economy.mjs (снятие штрафа). Не подключено к showAttackDialogNoWeapon (безоружная атака без диалога — принудительное применение без выбора игрока для штрафной способности сочли неверным по умолчанию)"
  },
  "action.bonusHalfMove": {
    label: "Бонусное полудействие, только на Движение",
    source: "Локус Стремительности (стр. 29)",
    reader: "module/combat/movement-actions.mjs — declareHalfMove (раз в Раунд, 0 ОД вместо 1)"
  },
  "technique.baseFullAttack": {
    label: "Раз в Раунд любая рукопашная атака считается имеющей базу Полная Атака",
    source: "Локус Сокрушения (стр. 31)",
    reader: "module/sheets/attack-dialog.mjs — meleeBaseKey в showAttackDialog/showAttackDialogNoWeapon; module/apps/game-session.mjs — isRoundCapabilityAvailable/markRoundCapabilityUsed"
  },

  // ── Ауры и особые правила ─────────────────────────────────────────────────
  "aura.touchedByFates": {
    label: "За Очко Бесчестия даёт демонам ниже рангом Трейт Touched by the Fates (1)",
    source: "Локус Фанатизма (стр. 28)",
    reader: "module/rules/daemon-locus.mjs (demonsInHeraldLocus/applyTouchedByFates), module/sheets/actor-sheet.mjs — onCapabilitySpend (кнопка «Потратить» панели ВОЗМОЖНОСТИ СЕЙЧАС)"
  },
  "horror.splitsIntoThree": {
    label: "Ужасы при смерти делятся на 3, а не на 2",
    source: "Локус Трансмогрификации (стр. 32)",
    // Базовое деление (Sahara 578-1f7a): кнопка «Разделение» на карточке урона
    // Ужаса ниже 0 Ран; Локус дружественного Герольда Тзинча в ½W м — 3 вместо 2.
    reader: "module/combat/horror-split.mjs::underTransmogrification → horrorSplitButtonHtml (combat/damage.mjs)"
  },
  "ignore.lingerTemplates": {
    label: "Игнорирует шаблоны со свойством Linger",
    source: "Локус Упорства (стр. 30)",
    reader: "module/regions/linger-zone.mjs — #onTrigger/_drift (иммунитет к попаданиям и дрейфу зоны)"
  },

  // ── Арсенал: блочные обходы Melee/Weapon Training ───────────────────────
  // «Персонаж считается имеющим все специализации Талантов Melee Training и
  // Weapon Training» — вместо покупки специализации на каждую категорию.
  "weapon.trained.legion": {
    label: "Владеет всем легионным вооружением без штрафов (Melee+Weapon Training)",
    source: "Legion Weapon Training / Тренировка Легиона (стр. 62)",
    reader: "module/rules/weapon-training.mjs — meleeTrainingStatus/weaponTrainingPenalty"
  },
  "weapon.trained.eldar": {
    label: "Владеет всем эльдарским вооружением без штрафов (Melee+Weapon Training)",
    source: "Eldar Weapon Training / Эльдарская Тренировка",
    reader: "module/rules/weapon-training.mjs — meleeTrainingStatus/weaponTrainingPenalty"
  },
  "weapon.trained.drukhari": {
    label: "Владеет всем друкхарийским вооружением без штрафов (Melee+Weapon Training)",
    source: "Kabalite Weapon Training / Тренировка Кабалита",
    reader: "module/rules/weapon-training.mjs — meleeTrainingStatus/weaponTrainingPenalty"
  },
  "weapon.trained.allMelee": {
    label: "Считается имеющим все специализации Melee Training",
    source: "Arms Master / Оружейный Мастер (стр. 62)",
    reader: "module/rules/weapon-training.mjs — meleeTrainingStatus"
  },

  // ── Безоружный бой (стр. 40) ──────────────────────────────────────────────
  "unarmed.warriorProfile": {
    label: "Профили безоружных ударов улучшены: d5 в уроне → d10",
    source: "Unarmed Warrior / Безоружный Воин",
    reader: "module/sheets/attack-dialog.mjs — profileOptions (requiresCapability у альт-профиля Кулака/Пинка/Удара головой)"
  },

  // ── Приёмы Талантов (стр. 14: «Дополнительные [Приёмы] можно найти в
  //    разделе «Таланты»») — MELEE_MANEUVERS.swift/lightning ─────────────────
  "technique.swiftAttack": {
    label: "Доступен Приём «Быстрая Атака»: попадание за каждый нечётный Успех (до WS.b)",
    source: "Swift Attack / Быстрая Атака",
    reader: "module/sheets/attack-dialog.mjs — computeManeuverOptions; module/combat/attack-outcome.mjs — hitCount(isSwift)"
  },
  "technique.lightningAttack": {
    label: "Доступен Приём «Молниеносная Атака»: попадание за каждый Успех (до WS.b)",
    source: "Lightning Attack / Молниеносная Атака",
    reader: "module/sheets/attack-dialog.mjs — computeManeuverOptions; module/combat/attack-outcome.mjs — hitCount(isLightning)"
  },
  "technique.counterAttack": {
    label: "После успешного Парирования может тут же атаковать тем же оружием со штрафом −10 (раз в Раунд)",
    source: "Counter Attack / Контратака",
    reader: "module/combat/defense.mjs — _performParry; module/hooks.mjs — кнопка «Контратака» в карточке чата"
  },

  "weapon.trained.allRanged": {
    label: "Считается имеющим все специализации Weapon Training",
    source: "Оракул Стали (Дар Кхорна, стр. 453-460): «владение всеми видами оружия». " +
            "Настоящую экзотику (weaponType:\"exotic\") не покрывает — она вообще не проверяется системой.",
    reader: "module/rules/weapon-training.mjs — weaponTrainingPenalty"
  },
  // ── Хват дальнобойного (wdbc-3hxg и потомки) ────────────────────────────
  "weapon.doubleGripPistol": {
    label: "Пистолет двумя руками: Прицеливание +15/+30 вместо +10/+20, Короткие/Длинные очереди +5/+10",
    source: "Double Grip / Двойной Хват (стр. 62), BS 35",
    reader: "module/sheets/attack-dialog.mjs — doubleGripActive"
  },
  "weapon.commandoCarbine": {
    label: "Карабины (свойство Carbine) в одной руке считаются пистолетами",
    source: "Commando / Командо (Стрелок), BS 45, S 40",
    reader: "module/sheets/attack-dialog.mjs — commandoGrip"
  },
  "weapon.oneHandedRifle": {
    label: "Винтовку и длинную винтовку можно держать одной рукой без штрафа",
    source: "Recoil Glove / Откатная Перчатка и Recoil Suppressors / Подавители Отдачи " +
            "(«позволяя стрелять из винтовки или длинной винтовки с одной руки без штрафа»); " +
            "Gun Arm / Дар «Рука-Пушка» (Дары Одержимых, 400 хр). " +
            "Класс basic — «Винтовка» и «Длинная Винтовка» книги живут в нём обе (стр. 171).",
    reader: "module/sheets/attack-dialog.mjs — oneHandRifleGrip; module/rules/hands.mjs — availableRangedGrips"
  },
  "weapon.noStandardAmmo": {
    label: "Пистолет или винтовка в предплечье не тратит стандартные боеприпасы",
    source: "Gun Arm / Дар «Рука-Пушка» (корбук, Элитные архетипы, 400 хр): " +
            "«…и оно больше не тратит стандартные боеприпасы при выстреле». " +
            "Классы pistol и basic — «пистолет или винтовка (в т.ч. длинная)» книги.",
    reader: "module/rules/gun-arm.mjs — gunArmAppliesTo; module/rules/ammo-free.mjs — ammoIsFree; " +
            "module/combat/attack.mjs — infiniteAmmo. Действует ТОЛЬКО на оружие с меткой " +
            "flags.warhammer-dbc.gunArmSource (какое именно вросло — выбирает ГМ кнопкой на листе Дара, " +
            "module/apps/gun-arm.mjs): возможность висит на акторе, а книга говорит про один ствол (wdbc-spsd)"
  },
  "weapon.oneHandedWarriorPath": {
    label: "Стрела Кхейна: стрельба одной рукой, дальность при этом не режется",
    source: "Книга Аэльдари, Арсенал/Сюрикен: «Персонаж, обладающий любым Путем Воина " +
            "на уровне Следующий, может стрелять из этого оружия держа его в одной руке " +
            "без траты в Rng». Выдаётся источником правил «paths» (rules/library/paths.mjs), " +
            "список подходящего оружия — там же (PATH_ONE_HANDED_WEAPONS).",
    reader: "module/sheets/attack-dialog.mjs — pathOneHandGrip; module/rules/hands.mjs — availableRangedGrips"
  },
  "weapon.ignoreRecoil": {
    label: "Отдача (Recoil X) не мешает стрелять одной рукой при нехватке S.b",
    source: "Recoil Glove / Откатная Перчатка, Good.Q и Best.Q («игнорирует свойство Recoil оружия»)",
    reader: "module/sheets/attack-dialog.mjs — recoilBlocksOneHand; module/rules/hands.mjs — effectiveRangedGripHands"
  },
  "weapon.oversizedIgnoreSizeStrength": {
    label: "Оружие не по размеру (Легион/Огрины): нет штрафов −10 за Размер и −10 за Бонус Силы; −10 за неудобную форму остаётся",
    source: "Recoil Glove / Откатная Перчатка, Best.Q («люди оперируют оружием Легиона и Огринов без штрафов за размер и S.b, но всё ещё с −10 за неудобную форму»)",
    reader: "module/rules/legion-fit.mjs — legionAttackPenalty(ignoresSizeStrength), подключено в module/sheets/attack-dialog.mjs. Огринизированное оружие (свойство ogryned) свои штрафы пока не считает вовсе — когда посчитает, обязано спрашивать этот же ключ"
  },
  "weapon.fanningRevolver": {
    label: "Револьвер в одной руке со свободной второй: Длинная очередь без штрафа −10",
    source: "Fanning / Быстрый Курок (Оружейник), BS 40, A 40",
    reader: "module/sheets/attack-dialog.mjs — fanningActive"
  },
  "mutation.burningHead": {
    label: "Удар головой меняет профиль: 1d10 E, Pen 0, Cheap Shot, Tainted",
    source: "Burning Head / Горящая Голова (Общие мутации, d100 43)",
    reader: "module/sheets/attack-dialog.mjs — profileOptions (requiresCapability у альт-профиля Удара головой)"
  },
  // ── Таланты Азуриани (DoomBC — Аэльдари, стр. 10) — Фаза 2, book-verified
  //    23-24.08.2026. Проверено кодом: Быстрая/Молниеносная Атака, Парирование,
  //    Disarm/Blade Binding и расчёт эффектов оружия живут в РАЗНЫХ файлах
  //    (attack-dialog.mjs / defense.mjs / weapon-properties.mjs) — общего
  //    читателя на "используй X вместо Y" не завести одним универсальным
  //    свопом, несмотря на текстовое сходство формулировок. Ключи ниже честно
  //    задокументированы (видны на листе), читатели дописываются по одному —
  //    см. doombc-mechanics-constructor Фаза 2 в памяти.
  "maneuver.fastLightning.baseCharge": {
    label: "Быстрая/Молниеносная Атака берёт базой Натиск (доп. реакция); после Бега — доп. одиночная атака за реакцию",
    source: "Asuryani Speed / Скорость Асуриан",
    reader: ""
  },
  "dodge.advantage.vsBurst": {
    label: "Преимущество на Уклонение/Парирование против Короткой/Длинной Очереди механизировано (wdbc-u0by) — burst = rofMode semi/full, тот же признак, что уже использует Storm of Lead",
    source: "Dancing Among The Fire / Танец Среди Огня",
    reader: "module/rules/dodge-advantage.mjs (danceOfFireAdvantage), module/combat/defense.mjs (_performDodge/_performParry)"
  },
  "maneuver.grantBrutalCharge.onCharge": {
    label: "Раз в бой после Натиска (до попаданий) можно получить Brutal Charge (+A.b); повторно — за очко судьбы",
    source: "Death Dance / Смертельный Танец",
    reader: "module/combat/death-dance.mjs + кнопка в module/sheets/attack-dialog.mjs (wdbc-sk8s)"
  },
  "skillSwap.acrobatics.forAthletics": {
    label: "Acrobatics вместо Athletics в соревновательных тестах / тестах от получаса",
    source: "Dexterity Technique / Техника Ловкости",
    reader: ""
  },
  "combat.eldarWeapon.gripStanceSwitch": {
    label: "Смена хвата/стойки эльдарским рукопашным оружием между атаками (между попаданиями при A 55 и Bl 2)",
    source: "Dexterous Fighter / Ловкий Боец",
    reader: ""
  },
  "charSwap.ag.forStr.weaponEffects": {
    label: "A.b вместо S.b во всех эффектах оружия, требующих S.b (включая метание)",
    source: "Eldanesh Technique / Техника Эльданеша",
    reader: ""
  },
  "actionPoint.bonusPerTurn.stacking3": {
    label: "+1 ОД за взятие (до 3, стакается копиями предмета) — смоделировано ActiveEffect на system.actionPoints.max. «На 3-м взятии — доп. действие с типом Атака за раунд»: в системе нет счётчика «атак за Ход» вовсе (проверено, wdbc-niv7) — доп. ОД от 3 копий уже практически позволяет лишнюю атаку через обычный расход ОД, отдельного примитива «доп. атака вне лимита» заводить не на чем.",
    source: "Eldar Agility / Эльдарская Ловкость",
    reader: "packs-src/talents/Азуриани/Eldar_Agility..., ActiveEffect system.actionPoints.max"
  },
  "stealth.advantage.plusSuccesses": {
    label: "Преимущество на Stealth механизировано (wdbc-u0by, kind:\"reroll\"/keepBest). +½A.b успехов на соревновательные тесты со Stealth — не механизировано: числовой бонус к Успехам не выражается существующими видами записи Конструктора",
    source: "Fast And Swift / Быстрый И Проворный",
    reader: "module/rules/item-rules.mjs (kind:\"reroll\" → rollMode-правило общего реестра)"
  },
  "skillSwap.acrobatics.forWsS.disarmBladeBinding": {
    label: "Acrobatics(A)+0 вместо WS/S в тестах Disarm/Blade Binding",
    source: "Nimble Blade / Ловкий Клинок",
    reader: ""
  },
  "weapon.canUse.witchsEdge": {
    label: "Может использовать оружие со свойством Witch's Edge",
    source: "Secrets of the Seer / Секреты Видящих",
    reader: ""
  },
  "movement.outOfCombatSpdBonus": {
    label: "+2 SPD вне боя; в бою — бонус к движению по итогам прошлого раунда (см. текст таланта)",
    source: "Speed of the Faolchú / Скорость Сокола",
    reader: "РЕАЛИЗОВАНО ЧАСТИЧНО (27.10.2026, Sahara task-bbe1): ТОЛЬКО Движение за Реакции (Полудвижение за 1, Полное за 2, без Свободной Атаки; условие «не двигался» меряется флагом movedThisTurn, ГМ обходит) — module/rules/talent-moves.mjs → module/combat/talent-move.mjs::declareTalentMove, пункт «Движение по Таланту» (module/combat/movement-actions.mjs::movementMenuItems); +2 SPD вне боя и бонус к движению по итогам прошлого раунда НЕ смоделированы"
  },
  "combat.parryCounterDisarm.acrobaticsSwap": {
    label: "Acrobatics(A) вместо Parry(WS)/WS; после Парирования+Контратаки — цепочка тестов на разоружение",
    source: "Ultanesh Technique / Техника Ультанеша",
    reader: ""
  },
  // Именованный флаг «нельзя обезоружить» (wdbc-egll) — общий для любого
  // источника с таким текстом. Актёрский уровень (не «этот конкретный
  // предмет в этой конкретной руке») — тот же компромисс детализации, что и у
  // остальных Возможностей без per-limb модели в системе. У Tentacle/Extra
  // Arm — безопасно грантить безусловно (постоянный эффект руки с этой
  // субмутацией, ничего не включает и не выключает). У gift.khorne.
  // livingWeapon иммунитет условный («до конца боя/сцены» после активации) —
  // подключён ЧЕРЕЗ activatable/active (module/data/item/mutation.mjs,
  // wdbc-egll: тот же тумблер, что у armorMod/armor в isItemActive(),
  // module/apps/effects.mjs), не безусловным грантом: весь предмет (в т.ч.
  // capabilityKey gift.khorne.livingWeapon самой Способности) гейтится
  // system.active, включает кнопка на листе (МУТАЦИИ И ДАРЫ БОГОВ,
  // mutgiftToggleActive). Полудействие+1 Бесчестия на активацию и авто-
  // выключение по концу боя/сцены — на столе, вручную (тот же уровень
  // автоматизации, что у Стойки/Базы).
  "combat.cannotBeDisarmed": {
    label: "Приём Обезоружить проходит с предупреждением у цели, но не снимает оружие — актёрский уровень, не привязано к конкретному предмету/руке",
    source: "Мутация: Tentacle, субмутация 4-5 «С Присосками» (Общие мутации); субмутация 7 «Опутанная Корнями» (Extra Arm); gift.khorne.livingWeapon, пока активирован — все три подключены (wdbc-egll)",
    reader: "module/constants/combat.mjs MELEE_CONTESTS.disarm (targetImmunityFlag) — module/combat/techniques.mjs::_showContestDialog"
  },
  "combat.someWeaponsUndisarmable": {
    label: "Часть оружия в руках цели выбить нельзя (Закалённое в Крови) — окно Обезоружить предупреждает «только другое оружие», бросок проходит",
    source: "Tempered in Blood / Закалённое в Крови (Берсерк Кхорна, core стр. 117)",
    reader: "module/rules/khorne-berserker.mjs::temperedRules — module/constants/combat.mjs MELEE_CONTESTS.disarm (targetPartialImmunityFlag) — module/combat/techniques.mjs::_showContestDialog"
  },
  "reroll.pathTest.sceneOnce": {
    label: "Раз за сцену/битву переброс теста своего Пути; повторный провал считается успехом с 1 успехом",
    source: "Understanding the Path / Понимание Пути",
    reader: ""
  },
  "damage.sneakAttack.plusPerBonus": {
    label: "+P.b к Dmg по застигнутой врасплох цели, пока она Оглушена (выбранная специализация атак)",
    source: "Unexpected Strike / Неожиданный Удар",
    reader: ""
  },

  // ── Таланты Друкхари / Боли (DoomBC — Аэльдари: Ответвления, стр. 8-9) —
  //    Фаза 2, book-verified 23-24.08.2026. Почти все — активные/условные
  //    реактивные способности (трать Боль/Реакцию → эффект), а не разовый
  //    бонус на взятие; Конструктор такое не применяет при получении, только
  //    документирует. Часть завязана на W.b/P.b (динамическая формула) —
  //    poolMax берёт только фиксированное число, не формулу.
  "pain.spend.vsPsychicOpposed": {
    label: "Во встречном тесте против нематериальной психосилы можно тратить Боль на +5 за пункт (даже проиграв тест)",
    source: "A Lost Ray of Light / Потерянный Луч Света", reader: ""
  },
  "weapon.provenVsHelpless.primitiveNatural": {
    label: "Атаки примитивным/безоружным/естественным оружием получают Proven (3) против паникующих/сбитых/без сознания целей",
    source: "Cruelty / Жестокость", reader: ""
  },
  "poison.noCalledShotRequired.handmade": {
    label: "Яды, изготовленные вручную для Отравителя, не требуют Избирательных попаданий; ими могут пользоваться и другие",
    source: "Disciple Of Shaimesh / Учение Шаимеш", reader: ""
  },
  "pain.freeGain.onceBattle.reactionEffect": {
    label: "Раз в бой получает 1 Боль без траты Реакции, получив выбранный эффект от противника (кроме Наркотика)",
    source: "Enjoyment / Наслаждение", reader: "module/combat/enjoyment.mjs (wdbc-sk8s)"
  },
  "maneuver.unlimitedFastLightning.hekatriiStance": {
    label: "В Стойке Гекатрии — неограниченные Быстрые/Молниеносные Атаки (ценой Реакции/Финта); доп. руки дерутся с −20 за руку",
    source: "Hekatrii Technique / Техника Гекатрии", reader: ""
  },
  "damage.escalateCondition.calledShotRepeat": {
    label: "Повторная Избирательная Атака, накладывающая уже имеющееся у цели Отравление/Кровотечение/Crippling/Piercing, усиливает состояние на +1 (не чаще раза в Раунд)",
    source: "Pain After Pain / Боль За Болью", reader: ""
  },
  "pain.transfer.allyReaction": {
    label: "Может передать 1 Боль союзному Друкхари (оба тратят Реакцию, в пределах общей дальности усвоения Боли)",
    source: "Share The Pain / Разделяя Боль", reader: ""
  },
  "pain.selfHarmForPain.combatStart": {
    label: "В начале боя может нанести себе до 3 непоглощаемого урона Свободным Действием и получить столько же Боли (в друкхарийской броне)",
    source: "Siphon Pain / Сифон Боли", reader: ""
  },
  "condition.denyLeapUp.afterStunProne": {
    label: "Цель успешного Оглушения при сбивании с ног не может использовать Leap Up; подъём без него стоит +1 действие. " +
      "Реализовано (23.10.2026): носитель, сбивая цель кнопкой Вырубания, ставит на неё метку (флаг leapUpDenied); пока цель Повалена, Вскочить на неё не действует, а любое вставание (обычным способом и прыжком) стоит +1 ОД сверх обычного — «всем помеченным +1 ОД» (толкование владельца: книга «а если его нет, то +1 ОД» двусмысленна). Метка уходит вместе с Состоянием «Повален». " +
      "Кувырок (Flip, Талант Избегания) тоже стоит помеченному +1 ОД (combat/flip.mjs); при нехватке ОД остаётся Повален. НЕ покрыто: Шагоход встаёт по своей карточке (combat/walker.mjs).",
    source: "That's Not All / Ещё Не Всё",
    reader: "module/rules/takedown.mjs (leapUpDenied, standUpExtraApCost); module/combat/takedown.mjs (метка ставится при сбивании кнопкой Вырубания); module/combat/movement-actions.mjs (declareStandUp, _standUpPlain, _standUpJump, пункт меню «Встать»); module/combat/flip.mjs (rollFlip); module/sheets/tabs/conditions.mjs (conditionRemoveFields('prone') снимает метку)"
  },
  "pain.absorbRange.perceptionScaling": {
    label: "Дальность поглощения Боли растёт на P.b м за каждое взятие (до 3 раз, по ступеням Psyniscience)",
    source: "Agony From Afar / Агония Издалека", reader: ""
  },
  "pain.maxBonus.willpowerScaling": {
    label: "Максимум Боли увеличен на W.b (можно брать до 3 раз) — формула, не фиксированное число, poolMax не годится",
    source: "Bottomless Soul / Бездонная Душа", reader: ""
  },
  "pain.bypassResistance.meleeKill": {
    label: "В ближнем бою получает Боль даже с целей, устойчивых к её поглощению (Сслиты, Астартес, Орки, Скитарии...), без сравнения характеристик",
    source: "Copious Slaughter / Обильная Резня", reader: ""
  },
  "action.bonusReaction.painTalentsOnly": {
    label: "Получает доп. Реакцию, тратимую только на таланты, связанные с Болью",
    source: "Cruel Desire / Жестокое Желание", reader: ""
  },
  "pain.bonusOnKill.fearedTarget": {
    label: "Убийство цели в состоянии Страха/Шока/Ужаса даёт ещё 1 Боль",
    source: "Deep Fear / Глубокий Страх", reader: ""
  },
  "pain.absorbViaHalfAction": {
    label: "Может поглощать Боль не только Реакцией, но и Полудействием",
    source: "Sadistic Pleasure / Садистическое Наслаждение", reader: ""
  },
  "ritual.groupPainHeal.tortureBeneficiary": {
    label: "Успешная 5-минутная пытка Беспомощного даёт всем причастным друкхари 2 Боли + 1d5 лечения всех Характеристик (+бонусы за доп. успехи, до W.b раз в сутки)",
    source: "Skillful Torture / Искусная Пытка", reader: "module/apps/torture.mjs showTortureDialog({skillful:true}) + resolveTorture; помощники — module/apps/skillful-torture.mjs (wdbc-sk8s)"
  },

  // ── Трейты Тиранид/Некрон, заведённые в Фазе 1 (23-24.08.2026) — бестиарий
  //    ещё не реализован, читатель появится вместе с ним.
  "immunity.tyranid.fearPsychicWarpTempDiseasePoison": {
    label: "Иммунитет к Подавлению, психосилам/Варп-эффектам на разум, холоду, жаре, болезням и ядам",
    source: "Tyranid / Тиранид", reader: "НЕТ КОНТЕНТА (справка Аудита 04.12.2026): в паках нет ни Черты, ни существ с ней — вернуться, когда появятся."
  },
  "aura.synapticFearless.ignoreInstinct": {
    label: "Тираниды в радиусе получают Fearless и игнорируют Инстинктивное Поведение",
    source: "Synaptic Creature / Синаптическое Существо", reader: "НЕТ КОНТЕНТА (справка Аудита 04.12.2026): в паках нет ни Черты, ни существ с ней — вернуться, когда появятся."
  },
  "aura.psychicPenalty.shadowInWarp": {
    label: "Псайкеры (не тираниды) в радиусе получают штраф на психотесты",
    source: "Shadow In The Warp / Тень В Варпе", reader: "НЕТ КОНТЕНТА (справка Аудита 04.12.2026): в паках нет ни Черты, ни существ с ней — вернуться, когда появятся."
  },
  "behavior.instinctive.noSynapse": {
    label: "Вне синаптической связи следует одному из инстинктов профиля: Прятаться/Кормёжка/Преследование",
    source: "Instinctive Behaviour / Инстинктивное Поведение", reader: "НЕТ КОНТЕНТА (справка Аудита 04.12.2026): в паках нет ни Черты, ни существ с ней — вернуться, когда появятся."
  },
  "resurrection.necron.reanimationProtocols": {
    label: "После смерти может пройти тест Regeneration(10) на восстание; при провале — шанс Phase Evacuation",
    source: "Reanimation Protocols / Реанимационные Протоколы", reader: "НЕТ КОНТЕНТА (справка Аудита 04.12.2026): в паках нет ни Черты, ни существ с ней — вернуться, когда появятся."
  },
  "resurrection.necron.phaseEvacuation": {
    label: "Не восставший через Reanimation Protocols с 99% шансом телепортируется в гробницу, иначе аннигилируется",
    source: "Phase Evacuation / Фазовая Эвакуация", reader: "НЕТ КОНТЕНТА (справка Аудита 04.12.2026): в паках нет ни Черты, ни существ с ней — вернуться, когда появятся."
  },
  "fury.necron.destroyerCult.bsInsteadOfPenalty": {
    label: "Вход в Ярость — свободное действие; Ярость даёт +10 BS вместо −20",
    source: "Destroyer Cult / Культ Уничтожения", reader: "НЕТ КОНТЕНТА (справка Аудита 04.12.2026): в паках нет ни Черты, ни существ с ней — вернуться, когда появятся."
  },
  "aura.heroicPresence.vehicleMorale": {
    label: "Даёт войскам Храбрость/Сплочение/Прикрытие на 3 успеха; влияет на расчёт командования и Героический Конец. Сделано (585-venerable): Храбрость и Прикрытие — аурой; Сплочение, риск героя и Героический Конец — за столом",
    source: "Heroic Presence / Героическое Присутствие", reader: "ЧАСТИЧНО: аура kind:\"aura\" Трейта машины (regions/auras.mjs) → служебная Черта «Воодушевление Героя» (traits, HeroicPresAura01): переброс Морали и +9 к Избеганию"
  },

  // ── Элитные Архетипы, заведённые в Фазе 1 — Сигиллиты (руны) и Шаман
  //    Зверолюдей (ритуалы Боли/Богов). Обе — полностью новые подсистемы,
  //    реализация масштаба отдельной сессии, не капалка.
  //
  //    Сигиллиты (wdbc-fsl9, 10.09.2026): экономика Рун РЕАЛЬНО заведена —
  //    пул system.sigilliteRunes, максимум/начисление/цена/списание. Три
  //    Таланта из шести подключены числами (Библиотека, Вычислитель, Рунный
  //    Удар).
  //
  //    wdbc-exjp (12.09.2026): список изученных Рун заведён (поле на самой
  //    психосиле, не на акторе — data/item/psychic-power.mjs) вместе с
  //    покупкой за опыт (кнопка в таблице Психосил, tabs/psychic.mjs::
  //    learnSigilliteRune) — это разблокировало Improvised Rune и Prometheus
  //    Fire.
  //
  //    wdbc-p2it (12.09.2026): Prepared Rune (Заготовленная Руна) подключена
  //    последней из шести — выбор ОДНОЙ Руны на бой (диалог при combatStart,
  //    rules/sigillite-runes-combat.mjs::processPreparedRuneCombatStart) и
  //    скидка I.b на её первую манифестацию в этом бою (rules/
  //    sigillite-runes.mjs::preparedRuneDiscount, вычитается из цены прямо в
  //    runeCostForPower/runeCostTotal). Все шесть Талантов ветки теперь
  //    подключены числами.
  //
  //    ВАЖНО: самих предметов (Элитный Архетип, Черта, шесть Талантов) в
  //    packs-src на 10.09.2026 НЕ БЫЛО ни одного — заведены той же сессией
  //    fsl9. Пока Черты нет, ни одна из этих возможностей никому не выдана, и
  //    вся ветка на столе молчит.
  "psychicPath.sigillites.runeMagic": {
    label: "Уникальный Путь Силы «Руны Сигиллитов» — своя экономика рун вместо обычных Психофокусов",
    source: "Sigillite Magic / Магия Сигиллитов",
    reader: "module/rules/sigillite-runes.mjs (пул, максимум, цена, список изученных Рун — wdbc-exjp), module/rules/sigillite-runes-combat.mjs (начисление по тактам боя, хуки в module/hooks.mjs), module/sheets/tabs/psychic.mjs (Путь PSY_PATHS.sigillite: виден только носителю, только Безопасный/Обычный режим, Феномен лишь на 99, Психофокус, списание Рун, гейт «манифестировать можно только изученную Руну»). НЕ смоделировано: −30 обнаружению манифестации и доп. −30 при варп-прорыве (теста обнаружения в системе нет), одновременное использование механик Инкантации/Медитации/Нечестивых Символов, доступ к Тауматургии."
  },
  "rune.sigillites.improvised": {
    label: "Может манифестировать НЕизученные Руны ценой R Dmg в руку + урона S/A/W",
    source: "Improvised Rune / Импровизированная Руна",
    reader: "module/rules/sigillite-runes.mjs::hasImprovisedRune/improvisedRuneCostUpdates — module/sheets/tabs/psychic.mjs (showManifestDialog: гейт «Руна не изучена → манифестация только через этот Талант»; executePsychotest: списывает 1 непогл. Рану + 1 к Мод. S/A/W, wdbc-exjp)."
  },
  "rune.sigillites.prepared": {
    label: "Одна выбранная руна дешевле на I.b в начале боя",
    source: "Prepared Rune / Заготовленная Руна",
    reader: "module/rules/sigillite-runes-combat.mjs::processPreparedRuneCombatStart (диалог выбора Руны, хук combatStart в module/hooks.mjs) — module/rules/sigillite-runes.mjs::preparedRuneDiscount/markPreparedRuneUsed (скидка и списание разового использования на бой) — module/sheets/tabs/psychic.mjs (showManifestDialog: цена уже со скидкой; executePsychotest: отмечает скидку потраченной, wdbc-p2it)."
  },
  "rune.sigillites.prometheusFire": {
    label: "Может изучать Руны Божественных психосил/Либрариума за +50 опыта сверху",
    source: "Prometheus Fire / Прометеев Огонь",
    reader: "module/rules/sigillite-runes.mjs::hasPrometheusFire/runeLearnInfo — снимает forbidden для Божественных дисциплин/Либрариума и удваивает цену изучения Руны (50→100), читает tabs/psychic.mjs::learnSigilliteRune (wdbc-exjp). «Игнорируя все уникальные требования» изучения (Генное Наследие/Покровительство/Метка/Cor) сверх Божественного гейта — НЕ смоделировано, эти требования и так не проверяются нигде при покупке психосилы (текстовые requirement)."
  },
  "rune.sigillites.library": {
    label: "Лимит рун +I.b + бонус от Forbidden Lore (Archeotech), до 3 взятий",
    source: "Rune Library / Библиотека Рун",
    reader: "module/rules/sigillite-runes.mjs::runeMax — считается ПОДСЧЁТОМ взятий Таланта по имени (как «Бездонная Душа»), применяется в module/rules/character.mjs. Записью Конструктора kind:\"poolMax\" не выражается: у той закрытый список из двух целей, и формула «I.b + ступени навыка» ей не по зубам."
  },
  "rune.sigillites.calculator": {
    label: "Первый ход в бою даёт +I.b рун, до 3 взятий",
    source: "Rune Calculator / Вычислитель Рун",
    reader: "module/rules/sigillite-runes-combat.mjs::processSigilliteRunesTurnStart — «раз за бой» через общий примитив rules/cooldown.mjs (unit \"battle\")."
  },
  "rune.sigillites.strike": {
    label: "Манифестация психосилы может тратить 4 руны за +1 эPR, повторно",
    source: "Rune Strike / Рунный Удар",
    reader: "module/sheets/tabs/psychic.mjs::showManifestDialog (выбор числа шагов) и ::executePsychotest (+эPR, цена, возврат I.b при провале); зажим по остатку Рун — module/rules/sigillite-runes.mjs::runeStrikeMax."
  },

  // ── Шаман Зверолюдей (wdbc-xxb7, DoomBC — Психокеры-Жабы, стр. 102-104) —
  //    книжный принцип: «Таланты Шамана Зверолюда чутка изменяются при
  //    наличии Метки одного из богов» (Кхорн/Нургл/Слаанеш/Тзинч),
  //    5 из 6 Талантов. Метка/простое Покровительство не различаются —
  //    гейт when.patronGod (module/rules/mech-when.mjs, entryWhenOk) читает
  //    ЕДИНОЕ actor.system.patronGod, ту же Покровительство, которым уже
  //    пользуется вся система (constants/patronage.mjs) — отдельного поля
  //    «Метка» на акторе нет, книжный порог Inf 70+ для «просто
  //    Покровительства» тоже не смоделирован. Каждый Талант несёт в
  //    Конструкторе одну kind:"capability" запись БЕЗ гейта (базовый эффект)
  //    и по одной с when.patronGod на god-ответвление — так лист актора
  //    показывает только реально доступную сейчас ветку, а не все четыре
  //    сразу. Само срабатывание (кнопка/бросок/наложение состояния на цель)
  //    не автоматизировано — общий паттерн проекта для триггерных
  //    способностей вне статичных видов Конструктора, см. capability-стабы
  //    «Мёртвое Могущество» Иннари выше в этом файле.
  "aura.beastmanShaman.primalHowl.base": {
    label: "Полное Действие раз в бой: союзники-зверолюди/мутанты в радиусе Cor.b×10 м получают +10 S/+10 T до начала следующего Хода персонажа, враги считают персонажа источником Fear (+1)",
    source: "Primal Howl / Первобытный Вой", reader: "module/combat/beastman-shaman.mjs — applyPrimalHowl(): раз/бой, радиус Cor.b×10 м. РЕАЛЬНО: временный ActiveEffect Fear(+1) на шамана и +10 S/+10 T каждому союзнику (system.characteristics.*.totalFx, снимается по границе Хода шамана, clearBeastmanShamanTempEffects). НЕ смоделировано: сам факт «враг считает персонажа источником Fear» как условие для его собственных тестов."
  },
  "aura.beastmanShaman.primalHowl.khorneVariant": {
    label: "Кхорн: бонус к T заменяется на +10 WS, рукопашный урон союзников +4, союзники без Frenzy входят в Ярость (с Frenzy — за Свободное Действие)",
    source: "Primal Howl / Первобытный Вой", reader: "module/combat/beastman-shaman.mjs — applyPrimalHowl(): РЕАЛЬНО — временный ActiveEffect +10 S/+10 WS (замена T→WS) каждому союзнику, союзники без Frenzy входят в Ярость (system.inRage). +4 Dmg рукопашным атакам — нет безопасного ключа эффекта для урона, не смоделировано."
  },
  "aura.beastmanShaman.primalHowl.nurgleVariant": {
    label: "Нургл: вместо бонуса к S — +1d10 аблативных ран, переброс проваленных тестов сопротивления движению",
    source: "Primal Howl / Первобытный Вой", reader: "module/combat/beastman-shaman.mjs — applyPrimalHowl(): РЕАЛЬНО — временный ActiveEffect +10 T (замена S→T) + реальные +1d10 Аблативных Ран (system.wounds.ablative/ablativeMax) каждому союзнику. Переброс тестов сопротивления движению — не смоделирован."
  },
  "aura.beastmanShaman.primalHowl.slaaneshVariant": {
    label: "Слаанеш: вместо обычных бонусов — +10 A до конца следующего Хода и снятие 1 Усталости; враги, провалившие тест на Страх, получают 1 Усталость",
    source: "Primal Howl / Первобытный Вой", reader: "module/combat/beastman-shaman.mjs — applyPrimalHowl(): РЕАЛЬНО — временный ActiveEffect +10 A (вместо S/T) + реальное −1 Усталость (system.fatigue.value) каждому союзнику. Усталость проваливших Страх врагов — не смоделирована (тест на Страх не запускается)."
  },
  "aura.beastmanShaman.primalHowl.tzeentchVariant": {
    label: "Тзинч: вместо обычных бонусов — +10 P союзникам; враги получают неизбегаемое попадание Hallucinogenic(1); варп-феномены до конца следующего хода получают +20",
    source: "Primal Howl / Первобытный Вой", reader: "module/combat/beastman-shaman.mjs — applyPrimalHowl(): РЕАЛЬНО — временный ActiveEffect +10 P (вместо S/T) каждому союзнику; Hallucinogenic(1) врагам — кнопка, переиспользующая настоящий движок Особых Свойств Оружия (combat/weapon-properties.mjs::buildTargetEffectButtons), тест и наложение состояния идут по нему, не по копии. +20 к варп-феноменам — не смоделировано."
  },
  "mark.beastmanShaman.hexMarkedPrey.base": {
    label: "Полудействие, Соревновательный тест W+0 vs W+10: цель получает Метку Проклятого до конца боя, союзники-зверолюди получают +15 на атаки против неё",
    source: "Hex-Marked Prey / Проклятая Метка", reader: "module/combat/beastman-shaman.mjs — applyHexMarkedPrey() (тест/флаг метки на цели) + rules/library/beastman-shaman.mjs::BEASTMAN_SHAMAN_RULES (правило \"beastmanShaman.hexMarkedPrey.allyBonus\", предикат rules/predicates.mjs::hexMarkedPreyAllyBonus) — РЕАЛЬНО: +15 к тесту Атаки любого зверолюда-союзника (effectiveRace(actor.system)===\"beastman\") по помеченной цели, тот же общий реестр правил, что Avatar of Slaughter. Проверять disposition/конкретную \"союзность\" не может — predicates.mjs не видит canvas, гейтит по расе."
  },
  "mark.beastmanShaman.hexMarkedPrey.khorneVariant": {
    label: "Кхорн: атаки союзников по цели получают Proven(3); крит с R-уроном дополнительно вызывает кровотечение",
    source: "Hex-Marked Prey / Проклятая Метка", reader: "module/rules/library/beastman-shaman.mjs::BEASTMAN_SHAMAN_RULES (правило \"beastmanShaman.hexMarkedPrey.khorneProven\", grantWeaponProp, wdbc-w8z4) — РЕАЛЬНО: Proven(3) сам доливается в Особые Свойства атак союзников-зверолюдей по цели. Доп. кровотечение на крите с R-уроном — не смоделировано."
  },
  "mark.beastmanShaman.hexMarkedPrey.nurgleVariant": {
    label: "Нургл: атаки союзников по цели получают Toxic(1); выживший при непоглощённом уроне провал T+10 в конце боя = Гниль Нургла",
    source: "Hex-Marked Prey / Проклятая Метка", reader: "module/rules/library/beastman-shaman.mjs::BEASTMAN_SHAMAN_RULES (правило \"beastmanShaman.hexMarkedPrey.nurgleToxic\", grantWeaponProp, wdbc-w8z4) — РЕАЛЬНО: Toxic(1) сам доливается в Особые Свойства атак союзников-зверолюдей по цели. Тест на Гниль Нургла в конце боя — не смоделирован."
  },
  "mark.beastmanShaman.hexMarkedPrey.slaaneshVariant": {
    label: "Слаанеш: цель не может добровольно удаляться от шамана дальше 20 м, штраф −10 Dodge/Parry против его атак; урон шамана цели восстанавливает ему 1d3 Раны",
    source: "Hex-Marked Prey / Проклятая Метка", reader: "module/combat/beastman-shaman.mjs — applyHexMarkedPrey(): текст в карточке; штраф Dodge/Parry и лечение шамана уроном по цели — не смоделированы."
  },
  "mark.beastmanShaman.hexMarkedPrey.tzeentchVariant": {
    label: "Тзинч: выбранная характеристика цели (S/T/A/I/W) −10 на время метки; провал цели по ней даёт шаману +5 к следующей манифестации психосилы",
    source: "Hex-Marked Prey / Проклятая Метка", reader: "module/combat/beastman-shaman.mjs — applyHexMarkedPrey(): текст в карточке; штраф −10 к характеристике цели и бонус к манифестации — не смоделированы."
  },
  "selfSacrifice.beastmanShaman.riteOfSelfSacrifice.base": {
    label: "Полудействие: 1d5+1 непоглощаемого R Dmg себе в руку → +2 эPR до конца следующего Хода, ближний бой получает Tainted на тот же срок",
    source: "Rite of Self-Sacrifice / Ритуал Самопожертвования", reader: "module/combat/beastman-shaman.mjs — applyRiteOfSelfSacrifice(): реально наносит 1d5+1 непоглощаемого урона (rules/wounds.mjs::applyWoundLoss). +2 эPR/Tainted до конца следующего Хода — не смоделированы."
  },
  "selfSacrifice.beastmanShaman.riteOfSelfSacrifice.khorneVariant": {
    label: "Кхорн: вместо эPR — бонус к Dmg = непоглощённый урон ×2; урон можно взять максимальным (6) без броска",
    source: "Rite of Self-Sacrifice / Ритуал Самопожертвования", reader: "module/combat/beastman-shaman.mjs — applyRiteOfSelfSacrifice(): самоурон применяется по-прежнему; бонус к Dmg=урон×2 — только текст в карточке."
  },
  "selfSacrifice.beastmanShaman.riteOfSelfSacrifice.nurgleVariant": {
    label: "Нургл: эPR-бонус −1, но в начале следующего хода восстанавливает бPR Ран и центрирует на себе 1d10+T.b C(Tx), Pen 0, Blast(T.b), Toxic(1)",
    source: "Rite of Self-Sacrifice / Ритуал Самопожертвования", reader: "module/combat/beastman-shaman.mjs — applyRiteOfSelfSacrifice(): самоурон применяется; регенерация бPR Ран и шаблон Toxic — не смоделированы, текст в карточке."
  },
  "selfSacrifice.beastmanShaman.riteOfSelfSacrifice.slaaneshVariant": {
    label: "Слаанеш: эPR-бонус −1, но +10 A, +2 Реакции и атака за Реакцию (штраф −15, вне лимита, только утончённым оружием/Bl 2)",
    source: "Rite of Self-Sacrifice / Ритуал Самопожертвования", reader: "module/combat/beastman-shaman.mjs — applyRiteOfSelfSacrifice(): самоурон применяется; +10 A/+2 Реакции/атака за Реакцию — не смоделированы."
  },
  "selfSacrifice.beastmanShaman.riteOfSelfSacrifice.tzeentchVariant": {
    label: "Тзинч: дополнительно +20 к манифестации следующей психосилы; во время ритуала — ускорение и +20 к самому ритуалу",
    source: "Rite of Self-Sacrifice / Ритуал Самопожертвования", reader: "module/combat/beastman-shaman.mjs — applyRiteOfSelfSacrifice(): самоурон применяется; бонус к манифестации психосилы — не смоделирован."
  },
  "aura.beastmanShaman.warpTaintedAura.base": {
    label: "Полудействие раз в час: аура 20 м до начала следующего Хода — не-еретики проваливший W−10 получают 1 Cor, союзники в ауре +20 к Сопротивлению (пока нет метки)",
    source: "Warp-Tainted Aura / Аура Скверны", reader: "module/combat/beastman-shaman.mjs — applyWarpTaintedAura(): раз/час (worldTime), радиус 20 м, реальный тест W−10 каждому врагу, провал → +1 Порча (system.corruption.value). +20 Сопротивления союзникам — реален (kind:testMod +20 на временной Черте, живьём подтверждено wdbc-5smq): галочка в диалоге теста Стойкости, снимается на начале следующего Хода шамана."
  },
  "aura.beastmanShaman.warpTaintedAura.khorneVariant": {
    label: "Кхорн: провалившие тест враги немедленно проходят тест на Fear(4)",
    source: "Warp-Tainted Aura / Аура Скверны", reader: "module/combat/beastman-shaman.mjs — applyWarpTaintedAura(): тест/Порча применяются как в базовом эффекте; Fear(4) провалившим — только текст в карточке."
  },
  "aura.beastmanShaman.warpTaintedAura.nurgleVariant": {
    label: "Нургл: провалившие враги Задыхаются (−30 на Удушение) в ауре; герметичная броня — попадание Corrosive(Cor.b)",
    source: "Warp-Tainted Aura / Аура Скверны", reader: "module/combat/beastman-shaman.mjs — applyWarpTaintedAura(): тест/Порча применяются; провалившие РЕАЛЬНО получают Состояние «Удушье» (system.conditions.suffocating, тот же CONDITIONS_DEF/токен-статус, что обычное книжное Удушье). Corrosive от герметичной брони — не смоделирован (нужен контекст реального попадания/брони)."
  },
  "aura.beastmanShaman.warpTaintedAura.slaaneshVariant": {
    label: "Слаанеш: провалившие враги очарованы — не атакуют шамана/стадо на Провалы Раунда, пока не атакованы первыми",
    source: "Warp-Tainted Aura / Аура Скверны", reader: "module/combat/beastman-shaman.mjs — applyWarpTaintedAura(): тест/Порча применяются; очарование врагов — не смоделировано."
  },
  "aura.beastmanShaman.warpTaintedAura.tzeentchVariant": {
    label: "Тзинч: провалившие враги смещаются на PR метров по горизонтали; внутри препятствия — 1d5 непоглощаемого X урона в торс и выталкивание",
    source: "Warp-Tainted Aura / Аура Скверны", reader: "module/combat/beastman-shaman.mjs — applyWarpTaintedAura(): тест/Порча применяются; смещение целей на PR метров — не смоделировано (нет геометрии в этой функции)."
  },
  "rune.beastmanShaman.boneRuneEtching.base": {
    label: "Создаёт руну (1 час, тест Schol.Lore(Occult)−20 + Trade−20, 1 Очко Бесчестия) с одной известной психосилой; в бою — Свободное Действие/Реакция, манифестация с Успехами = бPR на момент создания; лимит Cor.b рун",
    source: "Bone-Rune Etching / Костяная Рунопись", reader: ""
  },
  "rune.beastmanShaman.boneRuneEtching.khorneVariant": {
    label: "Кхорн: вместо психосилы — нуль-поле радиусом Cor.b×3 м на Cor.b раундов, не вредящее персонажу",
    source: "Bone-Rune Etching / Костяная Рунопись", reader: ""
  },
  "rune.beastmanShaman.boneRuneEtching.nurgleVariant": {
    label: "Нургл: психосила получает Toxic(2); шаблон/аура даёт Toxic(1) всем в нём; союзник от руны получает +PR аблативных ран",
    source: "Bone-Rune Etching / Костяная Рунопись", reader: ""
  },
  "rune.beastmanShaman.boneRuneEtching.slaaneshVariant": {
    label: "Слаанеш: после использования руну можно немедленно восстановить за Очко Бесчестия",
    source: "Bone-Rune Etching / Костяная Рунопись", reader: ""
  },
  "rune.beastmanShaman.boneRuneEtching.tzeentchVariant": {
    label: "Тзинч: при успешном создании — бросок на феномен (бонус PR×3, PR×2 на прорыв), запирается в руне и высвобождается на дистанции PR+W.b+Cor.b м",
    source: "Bone-Rune Etching / Костяная Рунопись", reader: ""
  },
  "ritual.beastmanShaman.summonHerdSpirits.grantsRitual": {
    label: "Открывает доступ к Ритуалу «Summon Herd Spirits / Призыв Духов Стада» (warhammer-dbc.rituals)",
    source: "Summon Herd Spirits / Призыв Духов Стада", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026): Талант даёт ритуал из пака rituals (Summon Herd Spirits) → module/apps/herd-spirits-summon.mjs, module/apps/ritual-cast.mjs"
  },
  "trigger.beastmanShaman.ritualBloodletting.onKillBuff": {
    label: "Убив живое существо с душой — Свободное Действие: персонаж и союзники-зверолюди в радиусе F м получают +5 ко всем тестам и иммунитет к Страху/Подавлению до начала следующего Хода (×2, если жертва была особо важной; не складывается)",
    source: "Ritual Bloodletting / Ритуал Кровопускания", reader: "module/combat/beastman-shaman.mjs — applyRitualBloodletting(): реальный радиус F.b и список союзников в чат, бонус (5/10 за важную жертву) — информационный флаг актора, не интегрирован в производные тесты (тот же уровень, что «Мёртвое Могущество» Иннари выше)."
  },
  "psyfocus.beastmanShaman.symbolOfPower.hornFocusAndPainBoost": {
    label: "Рог как Good.Q пси-фокус (10 мин на изготовление) + врождённый Comm.Q пси-фокус; при манифестации может добровольно получить 1d5+2 R Dmg Pen∞ за +2 эPR, тогда манифестация всегда вызывает варп-феномен +10; Natural Weapons → Deadly Natural Weapons + отдельный трейт рогов Deadly Natural Weapons (бPR, Рога) со свойством Tainted, пока есть покровительство",
    source: "Symbol of Power / Символ Власти", reader: "module/combat/beastman-shaman.mjs — applySymbolOfPowerGrant(): РЕАЛЬНО заменяет Natural Weapons на Deadly Natural Weapons и добавляет отдельный трейт рогов Deadly Natural Weapons (рейтинг = бPR персонажа на момент получения, не отслеживает рост ПР дальше). НЕ смоделировано: психо-фокус из рога/врождённый Comm.Q фокус, добровольная боль за +2 эPR, авто-феномен +10, свойство Tainted на рога, покровительство-условная проверка."
  },
  "skill.beastmanShaman.symbolOfPower.aversionAndCyberneticsExemption": {
    label: "Навыки Lore/Trade не считаются враждебными от Aversion to Order (обычные правила цены), нет штрафов от кибернетики/имплантов",
    source: "Symbol of Power / Символ Власти", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026): module/combat/beastman-shaman.mjs::hasSymbolOfPower/applySymbolOfPowerGrant, module/rules/predicates.mjs (lacksTrait Symbol of Power)"
  },
  "trait.beastmanShaman.symbolOfPower.loseStepchildrenOfTheGods": {
    label: "Персонаж лишается трейта Stepchildren of the Gods",
    source: "Symbol of Power / Символ Власти", reader: "module/combat/beastman-shaman.mjs — applySymbolOfPowerGrant() (Hooks.on(\"createItem\") в warhammer-dbc.mjs): РЕАЛЬНО снимает Stepchildren of the Gods при получении Symbol of Power, тот же безопасный приём удаления по имени, что race-def removesTraits (apps/races.mjs)."
  },

  // ── Таланты Певцов Кости (DoomBC — Аэльдари, стр. 11) — Фаза 2,
  //    book-verified 23.08.2026. Все — активные F.b-раз-за-сессию Полные
  //    Действия на психокостяную технику, не разовый бонус на взятие.
  "wraithbone.songOfRepair.techniqueOrArea": {
    label: "Костяная Песнь: восстанавливает структуру/AP техники (1 цель или область), до F.b раз за сессию",
    source: "Bone Song / Костяная Песня",
    reader: "module/combat/bone-song.mjs (wdbc-sk8s) — applyBoneSongSingle/applyBoneSongArea; кнопка в sheets/tabs/combat.mjs, диалог apps/wraithbone-song-dialog.mjs. AP техники не отслеживается движком — не смоделировано."
  },
  "wraithbone.conjure.itemOrWeapon": {
    label: "Создаёт психокостяной предмет/оружие (без Reinforced), до F.b раз за сессию",
    source: "Conjure Wraith / Вызвать Психокость",
    reader: "module/combat/conjure-wraith.mjs (wdbc-sk8s) — applyConjureWraith; кнопки в sheets/tabs/combat.mjs, пикер openCompendiumBrowser (gear/tools, maxAvailability −1, ИЛИ папка «Психокостяное» весь пул weapons без фильтра). «R» = Редкость/Доступность (подтверждено пользователем) — «до R−1» читается фиксированным порогом −1. «Обычное» оружие (не именное) — книжный эпитет, не автоматизируемый фильтр, тот же честный компромисс, что LOS у Resplendent Raiment."
  },
  "wraithbone.songOfShield.techniqueOrArea": {
    label: "Песнь Защиты: неперегружаемый щит-дефлектор технике (1 цель или область), до F.b раз за сессию",
    source: "Preservation / Защита",
    reader: "module/combat/preservation.mjs (wdbc-sk8s) — applyPreservationSingle/applyPreservationArea, встроенный Item type:forcefield; кнопка в sheets/tabs/combat.mjs. «Складывается с другими щитами» не смоделировано — движок берёт только сильнейший активный щит."
  },
  "wraithbone.songOfReformation.restoreOrDestroy": {
    label: "До F.b психокостяных вещей получают Восстановление или Разрушение (оружие/броня/снаряжение), до 3 раз за сессию",
    source: "Reformation Song / Песня Изменений",
    reader: "module/combat/reformation-song.mjs (wdbc-vwfk) — applyReformationSong, per-target пикер в apps/reformation-song-dialog.mjs (фильтр по item.system.wraithbone/wraithboneImmune), кнопка в sheets/tabs/combat.mjs. Полностью автоматизировано: AP брони (armorMod ±F.b/+½F.b до конца боя), глушение чужих модов/талантов на разрушенной броне (armor-mods.mjs::getInstalledArmorMods + reformationSongSuppressMods) и обнуление актёрского пула Аблативных Ран на то же «до конца боя», Reinforced оружия (до конца боя), заклинивание оружия (weapon.jammed/jamLockedRound — впервые в проекте реальное состояние, не разовая строка в чате; combat/attack.mjs пишет его при обычном срабатывании jamThreshold, снимается weapon-properties.mjs::clearWeaponJam), качество Снаряжения (шаг ±1 до конца боя), флаги weapon.destroyed/gear.malfunctioning (тот же паттерн, что armor.breached). Осталось решением за столом только само наполнение флагов wraithbone/wraithboneImmune для новых/самодельных предметов — готовой UI-галочки нет (тот же прецедент, что item.system.drukhari)."
  },
  "wraithbone.reshapeForCraft.halfSuccessesBack": {
    label: "Разрушает свой психокостяной предмет ради ½ успехов крафта на новый",
    source: "Reshape Song / Песня Изменения Формы", reader: ""
  },
  "wraithbone.songOfSwiftness.techniqueOrArea": {
    label: "Песнь Скорости: +SPD/манёвренность технике (1 цель или область) до конца боя, до 3 раз за сессию",
    source: "Song of Swiftness / Песня Стремительности",
    reader: "module/combat/song-of-swiftness.mjs (wdbc-sk8s) — applySongOfSwiftnessSingle/applySongOfSwiftnessArea, встроенный Item type:vehicleTrait, снимается по hooks.mjs::deleteCombat; кнопка в sheets/tabs/combat.mjs."
  },
  "wraithbone.spiritTalk.possessConstruct": {
    label: "Захватывает контроль над психокостяным конструктом на F.b раундов (встречный тест на враждебном), до 3 раз за сессию",
    source: "Spirit Talk / Духовный Разговор",
    reader: "module/combat/spirit-talk.mjs (wdbc-q30d) — triggerSpiritTalk (кнопка на вкладке БОЙ, 2 ОД, до 3 раз за сессию), applySpiritTalkPossession/processSpiritTalkRoundStart встраивают Combatant цели в очередь ходов сразу за кастером на F.b раундов (та же инфраструктура extra-turn.mjs/паттерн раундового хука, что Last Actor/Middle of the Hunt, wdbc-1rno). Дальность W м (WP+0, measureTokens/edgeM — та же геометрия, что у стрельбы) и предел размера «не больше призрачного лорда» (Wraithlord Size 2, Книга Эльдар: Техника) — гейт блокирует кнопку. Манифестация психосил через захваченный конструкт — rules/psychic-vessel.mjs (общий примитив с Путём Силы Псайбер-Фамильяра, PSY_PATHS.familiar), заметка Пути называет носителя по имени. НЕ смоделировано: характеристики/таланты/навыки персонажа на самом конструкте (у Техники в схеме вообще нет characteristics — подтверждено книжным stat-блоком Призрачного Стража/Лорда, тот же AP/Структура/Размер формат, что у прочей техники — заводить временный оверлей ради одной находки не оправдано, эффект остаётся на столе); сторона цели встречного теста WP+0 (Техника не несёт характеристику Воли) — автоматизирована только сторона персонажа (WP+0/Fel+10 на выбор системы, лучшее), исход подтверждает стол диалогом (тот же приём, что Deadly Effectiveness); сама дальность манифестации психосилы через носителя (sheets/tabs/psychic.mjs вообще не мерит дистанцию даже для собственной позиции кастера)."
  },
  "wraithbone.summonStelthene": {
    label: "Может призывать Стелхене так же, как психокость",
    source: "Stelthene Song / Песня Стелхене", reader: ""
  },
  "ritual.shaman.bloodletting": {
    label: "Убийство даёт разовый ритуал: +5 на тесты и иммунитет к Страху/Подавлению союзникам-зверолюдям в радиусе",
    source: "Ritual Bloodletting / Ритуал Кровопускания", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026): module/combat/beastman-shaman.mjs::ritualBloodlettingAvailable/applyRitualBloodletting"
  },
  "ritual.shaman.symbolOfPower": {
    label: "Рог как пси-фокус; можно жертвовать R Dmg за +2 эPR ценой автоматического феномена",
    source: "Symbol of Power / Символ Власти", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026): module/combat/beastman-shaman.mjs::hasSymbolOfPower/applySymbolOfPowerGrant"
  },
  "ritual.shaman.primalHowl": {
    label: "Раз в бой: союзники +10 S/T (по богу иначе), враги Fear(+1)",
    source: "Primal Howl / Первобытный Вой", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026): module/combat/beastman-shaman.mjs::primalHowlAvailable/applyPrimalHowl"
  },
  "ritual.shaman.hexMarkedPrey": {
    label: "Метит врага: союзники-зверолюди +15 на атаки по нему (по богу — доп. эффекты)",
    source: "Hex-Marked Prey / Проклятая Метка", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026): module/combat/beastman-shaman.mjs::hexMarkedPreyAvailable/applyHexMarkedPrey"
  },
  "ritual.shaman.selfSacrifice": {
    label: "Наносит себе урон ради +2 эPR и Tainted в ближнем бою (по богу — иначе)",
    source: "Rite of Self-Sacrifice / Ритуал Самопожертвования", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026): module/combat/beastman-shaman.mjs::riteOfSelfSacrificeAvailable/applyRiteOfSelfSacrifice"
  },
  "aura.shaman.warpTainted": {
    label: "Аура: не-еретики тест W−10 или 1 Cor, союзники +20 к Сопротивлению",
    source: "Warp-Tainted Aura / Аура Скверны", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026): module/combat/beastman-shaman.mjs::warpTaintedAuraAvailable/applyWarpTaintedAura"
  },
  "rune.shaman.boneRuneEtching": {
    label: "Вырезает руну психосилы на кости; активируется бесплатно с Успехами = бPR на момент создания",
    source: "Bone-Rune Etching / Костяная Рунопись", reader: ""
  },
  "ritual.shaman.summonHerdSpirits": {
    label: "Открывает ритуал «Призыв Духов Стада» (призыв Минотавра/Тролля/Великана)",
    source: "Summon Herd Spirits / Призыв Духов Стада", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026): module/apps/herd-spirits-summon.mjs ← module/apps/ritual-cast.mjs (ритуал Призыв Духов Стада)"
  },

  // ── Мелкие Изменения (DoomBC — Особые Псайкеры, стр. 4) — правки Вмешательства/
  //    Пси-Капюшона (combat/psy-detect.mjs::interfereReact).
  "psychic.interference.singleTestVsMundane": {
    label: "Вмешательство против не-псайкера проходит только первый тест, сравнивается напрямую с его психотестом",
    source: "Stop Grumbling! / Не Бухти!", reader: "читатель — combat/psy-detect.mjs::interferenceMode (task-53a7): не-псайкер получает кнопку Вмешательства, только тест WS, его Успехи вычитаются."
  },
  "psychic.interference.noPhysicalNoMeleeTest": {
    label: "Вмешательство больше не Физическое и не требует рукопашного теста",
    source: "Battle of the Wits / Битва Умов", reader: "читатель — combat/psy-detect.mjs::interferenceMode (task-53a7): без теста WS, Реакция не Физическая."
  },
  "psychic.interference.plusPsychicHoodSameRound": {
    label: "Может применить Вмешательство и Пси-Капюшон в тот же раунд за одну реакцию, эффекты складываются",
    source: "Countermeasure / Контрмера", reader: "читатель — combat/psy-detect.mjs::interferenceMode (task-53a7): тем же действием Пси-капюшон (psyHoodReact free)."
  },

  // ── Таланты Иннари (DoomBC — Аэльдари: Ответвления, ЭЛИТНЫЕ АРХЕТИПЫ ИННАРИ)
  //    — ресурс «Мёртвое Могущество» (system.deadMight, max=W.b×3) РЕАЛЬНО
  //    существует в actor.mjs (см. документацию рядом), но эти таланты все
  //    триггерные/условные (не разовый бонус на взятие), Конструктор не годится.
  "warpWeapon.bladeOfDeath.atMaxDeadMight": {
    label: "На максимуме Мёртвого Могущества рукопашные атаки клинковым оружием получают Warp Weapon",
    source: "Blade of Death / Клинок Смерти", reader: ""
  },
  "deadMight.spend.extremeBonusDamage": {
    label: "За 5 Мёртвого Могущества попадание получает Extreme(6/−1) и +W.b урона",
    source: "Conductor of Death / Проводник Смерти", reader: ""
  },
  "actionPoint.bonusOnFeintKill.extraMeleeAttack": {
    label: "Убийство после финта в том же раунде: раз в раунд +2 ОД (доп. рукопашная атака вне лимита не нужна — в системе нет счётчика атак за Ход, тот же вывод, что для Eldar Agility) — смоделировано КНОПКОЙ на вкладке БОЙ (wdbc-1rno, module/combat/deadly-effectiveness.mjs, module/rules/cooldown.mjs unit «round»). НЕ детектируется автоматически: в системе нет ни понятия «убийство»/смерть актора, ни отметки «применил Финт в этом раунде» — игрок сам подтверждает клик, система считает только «раз в Раунд» и сам +2 ОД (тот же честный компромисс, что у Категории C).",
    source: "Deadly Effectiveness / Смертоносная Эффективность", reader: "module/combat/deadly-effectiveness.mjs"
  },
  "deadMight.gainAtCombatStart.willpowerScaling": {
    label: "В начале боя получает +W.b Мёртвого Могущества",
    source: "Death Incarnate / Смерть Воплощённая", reader: ""
  },
  "deadMight.gainOnSoulBurn.willpowerTest": {
    label: "Непоглощённый урон через Выжигание Души: тест W даёт Мёртвое Могущество = успехам; убийство — W.b×2",
    source: "Devour the Soul / Пожрать Душу", reader: ""
  },
  "combat.advantageVsHorde.devastatingWsB": {
    label: "Против Орды (actor.type===\"horde\") — Преимущество на атаку (диалог атаки, авто) и на Уклонение/Парирование (реестр правил, module/rules/one-against-a-hundred.mjs); Низшие Миньоны не распознаются (нет поля «тир» на акторе). Devastating(WS.b) по Орде и предел входящего урона 10/раунд — не смоделированы (другие механики, не Преимущество)",
    source: "One Against A Hundred / Один Против Сотни", reader: "module/rules/one-against-a-hundred.mjs"
  },
  "damage.convertUnabsorbed.toWillpower": {
    label: "Раз в раунд может нанести непоглощённый урон в Волю (1d10+W.b) вместо обычного",
    source: "Vulnerability / Уязвимость", reader: ""
  },
  // ── Экзодиты — Воин Троп (DoomBC — Аэльдари: Ответвления, Архетипы Экзодитов)
  "exodite.pathWarrior.determinationToFight": {
    label: "При отрицательных ранах персонаж снижает получаемый урон на WP.b (после поглощения, мин.1) и получает +1 ОД — смоделировано (module/rules/determination-to-fight.mjs, читают module/combat/damage.mjs::applyDamageToActor и module/combat/action-economy.mjs::resetActionEconomy/effectiveActionPointsMax). При отрицательных ранах + прошлый раунд в Защитной Стойке — доп. снижение на WS.b (мин.1, тот же читатель урона) и +30 к тестам Парирования (module/combat/defense.mjs::_performParry) — тоже смоделировано (снимок Стойки на смену Раунда, hooks.mjs::updateCombat). «Лимит атак до 2» — не смоделирован: базовое правило «одна Атака за Ход» (стр. 32) в системе нигде не проверяется вовсе, не только для этого Таланта — заводить счётчик атак и включать проверку для ВСЕХ акторов системы это отдельная, гораздо более рискованная правка (меняет наблюдаемое поведение боя всем акторам, не только владельцу этого Таланта).",
    source: "Determination To Fight / Решительность Сражаться",
    reader: "module/rules/determination-to-fight.mjs, module/combat/damage.mjs::applyDamageToActor, module/combat/defense.mjs::_performParry, module/combat/action-economy.mjs::resetActionEconomy"
  },
  "exodite.pathWarrior.eternalGuardian": {
    label: "Unnatural WS архетипа меняется на +4, +1 очко судьбы. Против фракции, которую персонаж ранее побеждал: +2 Dmg и +1 Pen (или +3/+2 при Hatred…",
    source: "Eternal Guardian / Вечный Страж", reader: ""
  },
  "exodite.pathWarrior.eternalOath": {
    label: "Черта Воина Троп. Скован клятвой (нарушение — потеря бонусов архетипа). Авто-проходит социальные тесты против экзодитов,",
    source: "Eternal Oath / Вечная Клятва", reader: ""
  },
  "exodite.pathWarrior.selflessWarrior": {
    label: "Черта Воина Троп. Рядом с союзниками или защищая эльдарскую символику/строения: +1 рукопашного урона за каждую потерянную чётную рану (при >…",
    source: "Selfless Warrior / Самоотверженный Воин", reader: ""
  },
  "exodite.pathWarrior.spearStand": {
    label: "Успешно попав со стойки Частокол на +3 успеха, персонаж может совершить ещё одну свободную атаку до основной. Убив так противника,",
    source: "Spear Stand / Стойка Копья", reader: ""
  },
  "exodite.pathWarrior.stoppingForce": {
    label: "Свободная атака персонажа получает Crippling (2/+1), Extreme (7/−1) и Proven (4/+1). Если она убивает противника или делает беспомощным,",
    source: "Stopping Force / Останавливающая Сила", reader: ""
  },
  "exodite.pathWarrior.stormOnslaught": {
    label: "Преуспев в атаке на +5 успехов, персонаж может совершить точно такую же атаку (приём/стойка/база, с тем же бонусом) со штрафом −20;",
    source: "Storm Onslaught / Штормовой Натиск", reader: ""
  },
  "exodite.pathWarrior.swordStance": {
    label: "Парировав атаку на +3 успеха, персонаж проходит WS+20−20×Размер противника и при успехе перенаправляет вражескую атаку на самого противника…",
    source: "Sword Stance / Стойка Меча", reader: ""
  },
  "exodite.pathWarrior.virtuosoOfProtection": {
    label: "В Защитной Стойке: +1 реакция на физическое избегание и +20 на Парирование. Провалившему атаку противнику −30 на Вольт.",
    source: "Virtuoso of Protection / Виртуоз Защиты", reader: ""
  },
  "exodite.pathWarrior.virtuosoOfWeapons": {
    label: "Можно брать раз за каждое Оружие Наследия. Выбранный вид рукопашного оружия даёт +10 на все тесты с ним, Extreme (9/−1),",
    source: "Virtuoso of Weapons / Виртуоз Оружия", reader: ""
  },
  // ── Экзодиты — Воин Курноуса
  "exodite.kurnousWarrior.crushingGallop": {
    label: "Если скакун не передвигался больше SPD в прошлом раунде, он увеличивает натиск до значения Бега, +S.",
    source: "Crushing Gallop / Сокрушающий Галоп", reader: ""
  },
  "exodite.kurnousWarrior.eliteOfRiders": {
    label: "Черта Воина Курноуса. Survival и таланты ветки «Всадник» всегда дружественны. Получив урон впервые за ход,",
    source: "Elite of Riders / Элита Всадников", reader: ""
  },
  "exodite.kurnousWarrior.heroOfMyths": {
    label: "За каждую разницу в размерах в пользу противника персонаж и скакун получают +10 на все тесты атаки против него, а успешные атаки — +1 успех.",
    source: "Hero of Myths / Герой Мифов", reader: ""
  },
  "exodite.kurnousWarrior.knightlyLegacy": {
    label: "При верховой атаке натиском противник получает штраф к уклонению = успехи на атаке×5 (макс 40).",
    source: "Knightly Legacy / Рыцарское Наследие", reader: ""
  },
  "exodite.kurnousWarrior.lightTread": {
    label: "Персонаж на скакуне (и сам скакун) может передвигаться на любой скорости по трудному ландшафту.",
    source: "Light Tread / Лёгкая Поступь", reader: ""
  },
  "exodite.kurnousWarrior.richVariety": {
    label: "Персонаж может иметь до Unnatural P дополнительных скакунов с чертой Unbreakable Bond. С ними слабая психическая связь,",
    source: "Rich Variety / Богатое Разнообразие", reader: ""
  },
  "exodite.kurnousWarrior.unbreakableBond": {
    label: "Черта Воина Курноуса. Обменивается приказами со скакуном без физического общения. Тратя очко судьбы,",
    source: "Unbreakable Bond / Нерушимая Связь", reader: ""
  },
  "exodite.kurnousWarrior.unstoppableGallop": {
    label: "Действие таланта Thunder Charge распространяется на скакуна. При маневре напролом скакун получает бонус = ранг Survival×5 (Survival+0 → +5,",
    source: "Unstoppable Gallop / Неостановимый Галоп", reader: ""
  },
  "exodite.kurnousWarrior.unstoppableOnslaught": {
    label: "Когда персонаж атакует противника верховой атакой, его скакун (если имеет атаки) может за Свободное действие или реакцию атаковать после пер…",
    source: "Unstoppable Onslaught / Неостановимый Натиск", reader: ""
  },
  // ── Экзодиты — Танцор Войны
  "exodite.warDancer.artOfSpeed": {
    label: "Атакуя противника, персонаж получает бонус к урону = разнице SPD в свою пользу. При разнице 5+ — Proven (+3) и Extreme (6/−2);",
    source: "Art of Speed / Искусство Скорости", reader: ""
  },
  "exodite.warDancer.carvingOnBones": {
    label: "Черта Танцора Войны. Может создавать Фетиши, используя кости противника и Trade (Jeweler); заряды фетиша +A.b.",
    source: "Carving On Bones / Резьба На Костях", reader: ""
  },
  "exodite.warDancer.cognitionOfDance": {
    label: "+1 реакция на физические избегания. Успешное Парирование даёт +5 на Уклонение, успешное Уклонение — +5 на Парирование (складывается до +30,",
    source: "Cognition of Dance / Познание Танца", reader: ""
  },
  "exodite.warDancer.danceOfCarnage": {
    label: "Преуспев в рукопашной атаке на +5 успехов, персонаж может совершить движение до полудвижения; войдя в контакт с противником(ами),",
    source: "Dance of Carnage / Танец Рассечения", reader: "РЕАЛИЗОВАНО ЧАСТИЧНО (27.10.2026, Sahara task-bbe1, только Движение): рывок на Полудвижение пишется в бюджет пути; условие «5+ Успехов» и свободную атаку −30 подтверждает/делает игрок. module/rules/talent-moves.mjs (таблица: Движение, дистанция, цена, частота) → module/combat/talent-move.mjs::declareTalentMove, ::showTalentMoveDialog — пункт «Движение по Таланту» в меню Движения (module/combat/movement-actions.mjs::movementMenuItems); бюджет пути — module/rules/movement-path.mjs::grantMoveAllowance"
  },
  "exodite.warDancer.incessantDance": {
    label: "Атакуя одного и того же противника, за каждую совершённую по нему атаку (не обязательно попавшую) персонаж получает +10 на атаки (до +60;",
    source: "Incessant Dance / Непрекращающийся Танец", reader: ""
  },
  "exodite.warDancer.momentOfDancing": {
    label: "Успешно избежав рукопашной атаки на +2 успеха, персонаж может переместиться за спину противника; если его A.b выше P.b противника,",
    source: "Moment of Dancing / Момент Танца", reader: ""
  },
  "exodite.warDancer.shadowDance": {
    label: "Персонаж получает фокусы дисциплин Прорицание, Телекинез и Фантасмагория и может купить элитный архетип Теневой Провидец,",
    source: "Shadow Dance / Теневой Танец", reader: ""
  },
  "exodite.warDancer.worshippersOfDance": {
    label: "Черта Танцора Войны. Полудвижение SPD×2, Полное Движение SPD×3, Натиск SPD×6, Бег SPD×12. +1 реакция.",
    source: "Worshippers of Dance / Почитатели Танца", reader: "РЕАЛИЗОВАНО ЧАСТИЧНО (27.10.2026, Sahara task-bbe1, только дальность Движения): Полудвижение SPD×2, Полное ×3, Натиск ×6, Бег ×12 считает ЛИСТ (system.movement.*); +1 Реакция, безлимитные атаки и прочие эффекты Черты НЕ смоделированы. module/rules/speed-multipliers.mjs (таблица множителей) → module/rules/character/movement.mjs::prepareMovementDerived"
  },
  // ── Экзодиты — Лесной Владыка
  "exodite.forestLord.chosenVictim": {
    label: "За Свободное действие персонаж избирает враждебное существо Выбранной Жертвой (остаётся 1 очко судьбы, если было больше).",
    source: "Chosen Victim / Выбранная Жертва", reader: ""
  },
  "exodite.forestLord.lordOfTheExodites": {
    label: "Черта Лесного Владыки. Аура F.b×2: союзники +30 к тестам Морали и переброс. Полное действие: выводит до F.b союзников из Страха/Шока/Подавления.",
    source: "Lord of the Exodites / Повелитель Экзодитов",
    reader: "packs-src/aeldari-traits/…/Lord_of_the_Exodites (mechanics: aura+reroll), " +
      "module/combat/lord-of-exodites.mjs (clearMoraleConditions/rallyExoditeSquad/applyLordOfExoditesFailPenalty), " +
      "module/sheets/tabs/command.mjs::rollCommand (declaredSuccesses)"
  },
  "exodite.forestLord.rightToChoose": {
    label: "Персонаж может менять местами эффекты талантов The Beginning of the Hunt, The Middle of the Hunt и The End of the Hunt (например,",
    source: "Right to Choose / Право Избирать", reader: ""
  },
  "exodite.forestLord.theBeginningOfTheHunt": {
    label: "Избрав Духа Курноуса: подчинённые с копьём как основным оружием получают +10 к WS/T и могут входить в стойку Частокол за Свободное действие…",
    source: "The Beginning of the Hunt / Начало Охоты", reader: ""
  },
  "exodite.forestLord.theEndOfTheHunt": {
    label: "В начале 5-го и 6-го раундов все противники персонажа получают штраф ко всем броскам физического избегания/страха/шока/подавления/оглушения,",
    source: "The End of the Hunt / Конец Охоты", reader: ""
  },
  "exodite.forestLord.theEpitomeOfAristocracy": {
    label: "Персонаж считает все таланты группы «Лидерство» дружественными, F становится дружественной характеристикой.",
    source: "The Epitome of Aristocracy / Воплощение Аристократии", reader: ""
  },
  "exodite.forestLord.theMiddleOfTheHunt": {
    label: "В начале 3-го и 4-го раундов персонаж поднимает свою Инициативу на 10 — смоделировано (wdbc-1rno, module/combat/middle-of-the-hunt.mjs, hooks.mjs::updateCombat). Старая метка ошибочно описывала это как «доп. Ход» — книжный текст проще: плоский +10 к уже брошенной Инициативе, не лишний Combatant. Выбор до F.b союзников для +2 их Инициативе — НЕ смоделирован, нужен диалог выбора.",
    source: "The Middle of the Hunt / Середина Охоты", reader: "module/combat/middle-of-the-hunt.mjs"
  },
  "exodite.forestLord.weaponsOfTheNobleOnes": {
    label: "Черта Лесного Владыки. Используя копьё как основное оружие, перед боем может обратиться к Духу Курноуса (запрещает другое рукопашное оружие)…",
    source: "Weapons of the Noble Ones / Оружие Благородных", reader: ""
  },
  // ── Арлекины — Солитер (DoomBC — Аэльдари: Ответвления)
  "harlequin.solitaire.bowToTheAudience": {
    label: "За 3 ОД персонаж проходит Awareness(P)−20 против до P.b видимых противников, умножает степень успеха на три и до начала своего следующего Хода получает этот бонус на все физические действия против них, накладывая равный штраф на их физические Избегания — смоделировано кнопкой на вкладке БОЙ (wdbc-1rno, module/combat/bow-to-audience.mjs). Метка живёт на АТАКУЮЩЕМ (кто прошёл тест), не на цели — точнее книжного текста: бонус/штраф действуют только когда бьёт именно отметивший, читается module/sheets/attack-dialog.mjs по attackCtx.targetActor. Цели — до P.b из game.user.targets (тот же приём, что Bone Song). «На один Ход» прочитано как «до начала следующего Хода атакующего» (тот же такт, что усилитель Dread Wail) — не буквально «до конца текущего Хода», расхождение честно задокументировано.",
    source: "Bow to the Audience / Поклон Публике", reader: "module/combat/bow-to-audience.mjs"
  },
  "harlequin.solitaire.damnedActor": {
    label: "Черта Солитера (Аребенниан). Полный иммунитет к Выжиганию Души и психосилам демонов/псайкеров с Cor>20.",
    source: "Damned Actor / Проклятый Актёр", reader: ""
  },
  "harlequin.solitaire.inevitable": {
    label: "Персонаж игнорирует свойства Blast, Flush и Storm в физическом избегании (уворачивается как от одиночного выстрела, не тратя движение).",
    source: "Inevitable / Неизбежный", reader: ""
  },
  "harlequin.solitaire.justTheLight": {
    label: "Если персонаж потратил весь прошлый Ход на движение (или совершил хотя бы одно движение и сжёг остальные ОД), получает щит-дефлектор A.b×3 до начала следующего Хода — смоделировано (wdbc-1rno, module/combat/just-the-light.mjs, hooks.mjs::updateCombat конец Хода + action-economy.mjs сброс на старте следующего Хода, читается той же точкой incomingDamageReduction, что и Determination To Fight). НЕ смоделировано: «складывается с технологическими, но не колдовскими щитами» — incomingDamageReduction плоское число без разметки природы источника, ограничение на честном слове ГМ (тот же принцип, что Категория C).",
    source: "Just the Light / Лишь Свет", reader: "module/combat/just-the-light.mjs"
  },
  "harlequin.solitaire.lastActor": {
    label: "Черта Солитера. «Бросает трижды на инициативу (три хода в раунде)» — смоделировано (wdbc-1rno, module/combat/last-actor.mjs+extra-turn.mjs: 2 доп. Combatant при старте боя, hooks.mjs::combatStart). Остальные 7 пунктов (A.b реакций и 4 ОД, Парирование Flexible/любого размера, безлимитный контроль в рукопашной, авто-контратака/избегание, бонус от разницы A, урон = разница инициатив, любые рукопашные таланты на любые атаки) — не смоделированы, каждый требует своей точки в конвейере.",
    source: "Last Actor / Последний Актёр", reader: "module/combat/last-actor.mjs, module/combat/extra-turn.mjs"
  },
  "harlequin.solitaire.massacre": {
    label: "Успешно попав рукопашной атакой, персонаж может пройти Trade (Dance)(A)−20 и нанести ещё одну одиночную атаку; повторяет до провала,",
    source: "Massacre / Бойня", reader: ""
  },
  "harlequin.solitaire.skillOfKilling": {
    label: "Персонаж не получает штрафов от атак в сочленения. Все его рукопашные атаки получают Eldar Accurate и Eldar Precise.",
    source: "Skill of Killing / Мастерство Убийства", reader: ""
  },
  "harlequin.solitaire.theDoomedActor": {
    label: "Персонаж получает манифестацию психосил Хрономантии (PR = A.b, вместо W — A; без Варп-феноменов/прорывов) и бесплатно владеет: Внутренние Ча…",
    source: "The Doomed Actor / Роковой Актёр", reader: ""
  },
  // ── Арлекины — Теневой Провидец
  "harlequin.shadowseer.aBitOfAHassle": {
    label: "Существа под действием наркотиков или галлюцинаций получают −W.b×3 на сопротивление психосилам персонажа.",
    source: "A Bit of a Hassle / Лёгкий Морок", reader: ""
  },
  "harlequin.shadowseer.actorOfLiesAndDeception": {
    label: "Черта Теневого Провидца. Может считывать мысли в обход обычной защиты (кроме покровителей ксено-божеств).",
    source: "Actor of Lies and Deception / Актёр Лжи и Обмана", reader: ""
  },
  "harlequin.shadowseer.athesdan": {
    label: "Если противник проигрывает персонажу в любом психотесте и при этом под действием Hallucinogenic,",
    source: "Athesdan / Высший Теневой Провидец", reader: ""
  },
  "harlequin.shadowseer.conductiveHand": {
    label: "Все рукопашные атаки персонажа получают свойство Hallucinogenic (6). За Свободное действие персонаж может изменить тип урона своих рукопашны…",
    source: "Conductive Hand / Проводящая Длань", reader: ""
  },
  "harlequin.shadowseer.handTrick": {
    label: "Персонаж добавляет свойство Independent для крейданна (галлюциногенного граната). Может стрелять из него за реакцию в начале и в конце движе…",
    source: "Hand Trick / Ручной Фокус", reader: ""
  },
  "harlequin.shadowseer.twilightPuppeteer": {
    label: "Черта Теневого Провидца. Персонаж проходит проверки F через W (с бонусами Unnatural W), но Command — через F (кроме как для теневидцев).",
    source: "Twilight Puppeteer / Кукловод Сумерек", reader: ""
  },
  // ── Арлекины — Шут Смерти
  "harlequin.deathJester.deathIsNotTheEnd": {
    label: "Черта Шута Смерти. В начале раунда персонаж может пройти BS+10 и при успехе получить +2 Dmg на все стрелковые атаки до конца битвы;",
    source: "Death Is Not The End / Смерть – Это Не Конец", reader: ""
  },
  "harlequin.deathJester.domino": {
    label: "Когда противник проигрывает тест против Страха/Шока/Подавления от действий Шута Смерти,",
    source: "Domino / Домино", reader: ""
  },
  "harlequin.deathJester.eternalDespair": {
    label: "Все персонажи считаются неважными в расчёте тестов против Страха Шута Смерти. Провалив тест против страха от Шута Смерти и покинув поле битв…",
    source: "Eternal Despair / Вечное Отчаяние", reader: ""
  },
  "harlequin.deathJester.everyoneIsEqual": {
    label: "Нанеся минимум 5 непоглощённого урона технике, весь её экипаж проходит тест против Страха.",
    source: "Everyone Is Equal / Все Равны", reader: ""
  },
  "harlequin.deathJester.falseHopes": {
    label: "Раз в раунд, если противник успешно уворачивается от стрелковой атаки персонажа, тот может за реакцию сразу совершить одиночную атаку по нем…",
    source: "False Hopes / Ложные Надежды", reader: ""
  },
  "harlequin.deathJester.quickDeath": {
    label: "Персонаж добавляет полный BS.b к урону от стрелковых атак вместо ½ BS.b (включая Blast и Spray).",
    source: "Quick Death / Быстрая Смерть", reader: ""
  },
  "harlequin.deathJester.reaperOfTorment": {
    label: "Персонаж добавляет Felling (+12) всему оружию и Toxic (+4) всему неэнергетическому оружию. Его Felling, помимо Unnatural T,",
    source: "Reaper of Torment / Жнец Мучений", reader: ""
  },
  "harlequin.deathJester.sweepingStorm": {
    label: "С Крикуном персонаж за полудействие может отметить BS.b целей на ретинальном дисплее: +20 на стрельбу по ним, игнор укрытий,",
    source: "Sweeping Storm / Сметающий Шторм", reader: ""
  },
  // ── Общие (DoomBC — Основная книга, Таланты)
  "general.core.beyondHuman": {
    label: "Реализовано (сверка главы 3): Unnatural (+1) на привязанной при покупке Характеристике (лист, rules/character.mjs; рейтинг для степеней — rules/unnatural-characteristic.mjs); при переброске теста или атаки за Очко на карточке есть кнопка «оставить первый результат» с возвратом Очка (combat/beyond-human.mjs). Требование «Характеристика 70» проверяется по выбранной привязке (пикер), только девять Характеристик книги. НЕ покрыто: Очко Чемпиона (Вдохновляющее Присутствие) не возвращается — оно чужое; переброс из галочки окна броска не трогается — там уже есть выбор результата (стр. 26).",
    source: "Beyond Human / За Гранью Человека",
    reader: "module/rules/beyond-human.mjs; module/rules/character.mjs (Unnatural +1); module/rules/unnatural-characteristic.mjs; module/combat/beyond-human.mjs, module/hooks.mjs (doReroll + кнопка .wh-beyond-human-keep-btn); module/sheets/item-picker.mjs (привязка и требование)"
  },
  "general.core.combatFormation": {
    label: "Реализовано (wdbc-7zzr, сверка главы 3): носителю +1 к Инициативе (эффект) и I.b вместо A.b (combat.initiativeChar.int). Соратникам — кнопка «Поделиться планом»: выбранным (T) токенам ставится отметка combatFormation, лист даёт +1 и I.b до конца боя. Кому рассказал план — решение игрока (выбор токенов); срок «до конца боя» — допущение.",
    source: "Combat Formation / Боевое Построение",
    reader: "module/rules/initiative.mjs (initiativeCharKey); module/rules/combat-formation.mjs; module/rules/character.mjs (+1 по отметке); module/combat/combat-formation.mjs; module/apps/item-script.mjs (shareCombatFormation); module/hooks.mjs (deleteCombat)"
  },
  "general.core.combatSense": {
    label: "Реализовано (wdbc-7zzr): P.b вместо A.b при броске Инициативы — возможность combat.initiativeChar.per, берётся лучшая из разрешённых.",
    source: "Combat Sense / Чувство Боя",
    reader: "module/rules/initiative.mjs (initiativeCharKey)"
  },
  "general.core.fastestHand": {
    label: "Реализовано (wdbc-7zzr): +WS.b/BS.b к Инициативе, пока в руках только ножи и/или пистолеты (rules/hands.mjs); любое другое оружие в руках отменяет надбавку.",
    source: "Fastest Hand / Самая Быстрая Рука",
    reader: "module/rules/initiative.mjs (fastestHandBonus); module/rules/hands.mjs"
  },
  "general.core.lightningReflexes": {
    label: "Реализовано (wdbc-7zzr): +1 бросок Инициативы (combat.initiativeExtraRoll), берётся лучший; складывается с «трижды» Эльдарского Тела (4 броска).",
    source: "Lightning Reflexes / Молниеносные Рефлексы",
    reader: "module/rules/initiative.mjs (initiativeRolls); module/documents/combatant.mjs"
  },
  "general.core.mastery": {
    label: "Реализовано (сверка главы 3): привязка к Навыку при покупке (пикер, требование «Навык+30»); автоуспех за Очко Бесчестия — пункт меню Очков на карточке теста, Успехи = Бонус Характеристики, поправки не хуже +0 (combat/mastery.mjs); 5+ Успехов в тесте Навыка — строка «Критический Успех» (rules/kind-outcome.mjs). НЕ покрыто: выбор до 3 стандартных эффектов Крит. Успеха с разрешения ГМа — за столом; автоуспех предлагается после броска (допущение).",
    source: "Mastery / Мастерство",
    reader: "module/rules/mastery.mjs; module/combat/mastery.mjs; module/hooks.mjs (меню Очков); module/rules/kind-outcome.mjs, module/sheets/actor-sheet.mjs (крит 5+); module/sheets/item-picker.mjs (привязка и требование)"
  },
  "general.core.paranoia": {
    label: "Реализовано (сверка главы 3): +2 к Инициативе (эффект); кнопка «Тайный тест на угрозу» бросает d100 за персонажа против лучшего из P и Awareness и шепчет результат только ГМу. КОГДА проводить проверку — решает ГМ.",
    source: "Paranoia / Паранойя",
    reader: "запись kind:\"script\" на самом Таланте (packs-src/talents/Общие/Paranoia); эффект system.initiative"
  },
  "general.core.rapidReaction": {
    label: "РЕАЛИЗОВАНО (wdbc-1rno.3): реакция на Состояние conditions.surprised (стр. 12, начало боя) — кнопка-приглашение в начале Хода, тест A+0, успех восстанавливает ОД/Реакции этого Хода. Про per-attack «Цель Врасплох» (стр. 32) эта находка не была — то другой книжный пункт.",
    source: "Rapid Reaction / Быстрая Реакция",
    reader: "module/rules/rapid-reaction.mjs (hasRapidReaction), module/combat/rapid-reaction.mjs (подсказка+тест), module/hooks.mjs (updateCombat — снимок wasSurprised до resetActionEconomy, кнопка .wh-rapid-reaction-btn)"
  },
  // ── Смелость (DoomBC — Основная книга, Таланты)
  "courage.core.fearless": {
    label: "Персонаж автоматически проходит тесты Морали, но, чтобы выйти из боя или отказаться от драки, должен пройти W+0.",
    source: "Fearless / Бесстрашный",
    reader: "module/rules/morale-auto.mjs::moraleAutoPass — автопроход тестов Морали (как Ярость): rules/morale-test.mjs (Шок, Паника от Горения, Подавление и его преодоление), combat/fear.mjs (Страх), combat/intimidate.mjs, combat/field-execution.mjs, apps/torture.mjs (Пытка и Искусная Пытка — жертва); тест W+0 «выйти из боя» остаётся столу"
  },
  "courage.core.fireman": {
    label: "Персонаж не паникует от Горения и получает +30 на тесты тушения себя или других.",
    source: "Fireman / Пожарный",
    reader: "module/combat/condition-ticks.mjs::rollBurningPanicTest (нет теста Паники от Горения) + module/combat/extinguish.mjs::extinguishBurning (+30 тушащему)"
  },
  "courage.core.idolater": {
    label: "В присутствии своего кумира персонаж авто-проходит тесты Морали, но получает −30 на встречные броски против Команд и социального взаимодейст…",
    source: "Idolater / Идолопоклонник",
    reader: "module/rules/morale-auto.mjs (автопроход Морали при system.idolNearby — галочка «Кумир рядом» на вкладке Боя) + module/rules/situational-social-talents.mjs (галочка −30 на встречные против кумира)"
  },
  "courage.core.jaded": {
    label: "Персонаж автоматически проходит тесты на Страх при виде крови, смерти, насилия и прочих земных ужасов.",
    source: "Jaded / Пресыщенный",
    reader: "module/sheets/tabs/disorders.mjs (галочка «Земной ужас» в окне Страха, только носителю) → module/combat/fear.mjs (properties.mundaneHorror → автоуспех)"
  },
  "courage.core.mindKiller": {
    label: "Персонаж отнимает ½I (окр.▼) от бросков на Шок и, будучи Подавлен или в Панике от Горения/Удушья, может пройти I−10,",
    source: "Mind Killer / Убийца Разума", reader: ""
  },
  "courage.core.nervesOfSteel": {
    label: "Персонаж может перебрасывать тесты на Подавление.",
    source: "Nerves of Steel / Стальные Нервы",
    reader: "Конструктор МЕХАНИКА (packs-src/talents/Смелость/Nerves_of_Steel) — kind:\"reroll\", rerollScope «suppression»; module/rules/item-rules.mjs::scopeTarget, module/rules/resolve-test.mjs::effectAppliesTo (ctx.suppressionTest), module/rules/morale-test.mjs (opts.suppression), module/combat/suppression.mjs::rollSuppressionTest"
  },
  "courage.core.unshakeableWill": {
    label: "Персонаж может перебрасывать тесты Морали.",
    source: "Unshakeable Will / Несокрушимая Воля",
    reader: "Конструктор МЕХАНИКА (packs-src/talents/Смелость/Unshakeable_Will) — kind:\"reroll\", rerollScope «morale»; module/rules/item-rules.mjs::scopeTarget, module/rules/resolve-test.mjs::effectAppliesTo"
  },
  // ── Скитарии
  "skitarii.core.boonOfOmnissiah": {
    label: "Подключившись к электросети и имея нужные сырые материалы, Скитарий за смену работы без инструментов и тестов может создать или перезарядить…",
    source: "Boon of Omnissiah / Дар Омниссии", reader: "module/combat/skitarii-modules.mjs::useBoonOfOmnissiah (кнопка Таланта) + module/rules/skitarii-modules.mjs::boonWeaponOk"
  },
  "skitarii.core.cyberdeacon": {
    label: "Скитарий может генерировать и накапливать мотивирующую силу как персонаж с Имплантами Механикум, но на 1 в Ход меньше.",
    source: "Cyberdeacon / Кибердьякон", reader: "module/rules/character/final-pools.mjs (восстановление ⚙ −1); накопление — как у носителя Имплантов Механикум"
  },
  "skitarii.core.deliveranceOfArkhan": {
    label: "Попав в поле Haywire интенсивностью 7+, Скитарий может получить 1 Усталости или потратить 1 заряд Актуаторных Банков,",
    source: "Deliverance of Arkhan / Избавление Аркхана", reader: "module/combat/skitarii-modules.mjs::arkhanHaywireNote (карточка ЭМИ 7+, combat/damage.mjs::_applyHaywire) + useDeliveranceOfArkhan (кнопки .wh-arkhan-btn, module/hooks.mjs): +1 Усталость или −1 заряд Актуаторных Банков (Латы +1 к Катушке — constants/implant-mechanics.mjs, packs-src energyMax; rules/skitarii-modules.mjs::arkhanCanPayCharge)"
  },
  "skitarii.core.shiftingMantle": {
    label: "Раз в Ход за ментальное свободное действие Скитарий может отключить один Модуль и/или включить другой.",
    source: "Shifting Mantle / Смещающаяся Мантия", reader: "module/combat/skitarii-modules.mjs::toggleSkitariiModule (кнопка .skitarii-module-toggle на вкладке Эффекты, флаг импланта disabled) + module/rules/skitarii-modules.mjs::moduleLimits (mantle +2 установленных), mantleSwapAllowed"
  },
  "skitarii.core.skitariiAlpha": {
    label: "Скитарий увеличивает максимум своих установленных и активных Модулей на 1.",
    source: "Skitarii Alpha / Скитарий Альфа", reader: "module/rules/skitarii-modules.mjs::moduleLimits (alpha) + module/rules/predicates.mjs::skitariiModulesOverLimit + module/rules/library/skitarii.mjs (−30 сверх лимита)"
  },
  // ── Мудрец
  "sage.core.foresight": {
    label: "Потратив 5 минут на обдумывание задачи, персонаж может избрать лучший курс действий и получить +10 на следующий тест I,",
    source: "Foresight / Предусмотрительность",
    reader: "module/apps/talent-actions.mjs (кнопка «Обдумать 5 мин» на листе Таланта) + module/rules/situational.mjs foresightBonus (+10 на следующий тест I) + sheets/actor-sheet.mjs _runTest (clearForesight)"
  },
  "sage.core.infusedKnowledge": {
    label: "Персонаж считается имеющим все Common Lore и Scholastic Lore на +0. Он не получает их в расчёте продвижений и должен изучать как обычно, чтобы продвинуть на +10 и выше или для изучения другого Таланта. Смоделировано (решение владельца 24.10.2026): +0 только для тестов — итог записи не ниже +0; ступень и пороги Талантов не меняются.",
    source: "Infused Knowledge / Вложенные Знания",
    reader: "module/rules/character.mjs — расчёт групповых Навыков (loreFloor: итог entry.total Common/Scholastic Lore не ниже +0); constants/talent-requirements.mjs читает ступень (rank), поэтому пороги не затронуты. Опознаётся по имени Таланта."
  },
  "sage.core.totalRecall": {
    label: "Всегда дружественный для Космодесантников. Персонаж способен вспоминать мельчайшие детали прошедших событий без тестов и запоминать массивы…",
    source: "Total Recall / Идеальная Память", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Total Recall / Идеальная Память»): module/sheets/item-picker.mjs"
  },
  "sage.core.wisdomOfTheAncients": {
    label: "Персонаж может потратить 1 Очко Бесчестия, чтобы попросить ГМа о подсказке к текущей ситуации,",
    source: "Wisdom of the Ancients / Мудрость Древних", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Wisdom of the Ancients / Мудрость Древних»): кнопка на панели «Возможности сейчас» и «▶ Запустить» в Механике — списывает 1 Очко Бесчестия (без Очка кнопка неактивна) и пишет в чат, что персонаж просит ГМа о подсказке. Вручную: сам ответ ГМа."
  },
  // ── Метание
  "throwing.core.balearic": {
    label: "Персонаж добавляет ½A.b (окр.▲) к S.b в расчёте дальности и урона метательного и примитивного стрелкового оружия.",
    source: "Balearic / Балеарец",
    reader: "module/rules/throwing-talents.mjs::balearicSbBonus ← combat/attack.mjs (урон метательного: +½A.b окр.▲ к S.b под множители S.b). НЕ сделано: дальность (S.b×3 м) и «примитивное стрелковое» (S.b к урону такому оружию система не добавляет вовсе)"
  },
  "throwing.core.clobber": {
    label: "Попадая по цели метательным оружием (в т.ч. импровизированным), весящим ≥¼ цели, цель проходит S+0 или Сбивается с ног.",
    source: "Clobber / Поколотить",
    reader: "module/combat/clobber.mjs (clobberOfferFor/clobberOfferHtml/resolveClobberClick), module/rules/throwing-talents.mjs::clobberPlan ← module/combat/attack.mjs (карточка попадания метательным), module/combat/improvised-item.mjs (Метнуть предмет), module/hooks.mjs (клик). Вес цели = тело (Записи → Вес, у NPC бестиария обычно не заполнен — тогда карточка просит сравнить вручную) + носимое; кнопка не знает, Уклонилась ли цель; персонаж-снаряд из Борьбы не покрыт"
  },
  "throwing.core.grenadeCooking": {
    label: "Перед броском гранаты персонаж может пройти Logic(I)+0. При Успехе Уклонения от гранаты получают −5×Успехи.",
    source: "Grenade Cooking / Выдержка Гранаты",
    reader: "module/combat/grenade-cooking.mjs::resolveGrenadeCooking (тест Logic(I)+0 до броска), module/rules/throwing-talents.mjs (grenadeCookingApplies/Offered/DodgePenalty) ← module/combat/attack.mjs (cookingPenalty в Уклонении карточки, оплата в talentPaid.cooking), module/sheets/attack/talent-toggles.mjs (галочка). Успех: −5×Успехи на Уклонение; Провал: пометка «Очень Ненадёжное» только в карточке — метательное оружие в системе не клинит вовсе"
  },
  "throwing.core.grenadier": {
    label: "Если брошенная граната промахнулась, персонаж может уменьшить дистанцию смещения на BS.b.",
    source: "Grenadier / Гренадер",
    reader: "module/rules/throwing-talents.mjs (grenadierScatterReduce), module/combat/attack.mjs (blastScatter.grenadier), module/combat/attack-card.mjs (кнопки), module/combat/grenadier.mjs, module/hooks.mjs. Смещение бросается только у Взрывного «под цель»; рикошет броска гранаты в системе не моделируется"
  },
  "throwing.core.runningThrow": {
    label: "Раз в Ход, совершая любое Движение, персонаж может пройти Acrobatics−10, чтобы совершить дополнительную атаку метательным оружием или гранат…",
    source: "Running Throw / Бросок на Бегу",
    reader: "module/combat/running-throw.mjs (offerRunningThrow ← combat/movement-actions.mjs::markMovedThisTurn на первом Движении Хода в бою; resolveRunningThrowClick: Acrobatics−10, «раз в Ход» тратится попыткой), module/rules/throwing-talents.mjs (runningThrowEligibleWeapon, флаги runningThrowUsed/Pending), module/combat/free-shot.mjs (kind runningThrow → окно атаки без ОД), module/sheets/attack-dialog.mjs (Rng S.b×2), module/rules/run-and-gun.mjs (не запирает прицел, не Атака Хода), module/hooks.mjs. Допущения: бомба = weaponType explosive; «любое Движение» = первое Движение Хода (действие Движения или перемещение токена)"
  },
  "throwing.core.volleyThrow": {
    label: "Персонаж может использовать метательные ножи, флешеты и подобное метательное оружие в режиме длинной очереди с модификатором +0 вместо −10 и…",
    source: "Volley Throw / Залповый Бросок",
    reader: "module/rules/throwing-talents.mjs::volleyThrowApplies/volleyRof ← module/sheets/attack-dialog.mjs (режим «Залповый Бросок»: Длинная очередь +0, поле RoF 2..4, без Прицеливания — тот же механизм, что у Быстрого Курка), module/combat/attack.mjs (зажим RoF 2..4, расход и попадания по выбранному RoF). Метательное «по размеру»: класс «Метательное», не граната/бомба/ракета/экзотика, вес ≤0,3 кг или не заполнен (допущение); вариант «<кол. пальцев>−1» не ведётся"
  },
  // ── Огнемётчик
  "flamer.core.fireDance": {
    label: "Накрывая цели шаблоном огнемёта, после тестов А на избегание от огня, но до настоящих Избеганий,",
    source: "Fire Dance / Танец Пламени", reader: "module/rules/fire-dance.mjs (fireDanceActive, fireDancePanicMod), module/combat/weapon-properties.mjs (вторая кнопка Горения −20, data-wp-fire-dance), module/hooks.mjs::_applyWeaponPropEffect (раз на карточку, метка fireDancePanic), module/combat/condition-ticks.mjs::rollBurningPanicTest (−40 к первому тесту Паники)"
  },
  "flamer.core.fireMaze": {
    label: "Стреляя из огнемёта, персонаж бросает на свойство Linger 2 раза и выбирает один результат по своему усмотрению.",
    source: "Fire Maze / Лабиринт Пламени", reader: "module/rules/fire-dance.mjs (hasFireMaze), module/hooks.mjs (кнопка «Разместить шаблон»: Linger кубиком бросается дважды), module/combat/fire-maze.mjs (выбор результата)"
  },
  "flamer.core.friendlyFire": {
    label: "Стреляя из оружия со свойством Spray, персонаж может дать всем целям в пределах дистанции по своему выбору +30 на тест А для избегания от по…",
    source: "Friendly Fire / Дружественный Огонь",
    reader: "module/combat/defense.mjs::_performSprayCancel (friendlyFireBonus, +30 не-врагам стрелка по токенам), module/rules/flamer-talents.mjs, module/combat/attack.mjs (строка карточки). Выбор целей по одной не моделируется"
  },
  "flamer.core.pyromaniac": {
    label: "Цели должны перебрасывать успешные тесты, чтобы не загореться от атак персонажа оружием со свойствами Spray и Flame,",
    source: "Pyromaniac / Пироман",
    reader: "module/rules/flamer-talents.mjs (pyromaniacActive, pyromaniacCoverPenalty), module/combat/weapon-properties.mjs (data-wp-pyromaniac), module/hooks.mjs::_applyWeaponPropEffect (переброс успеха и −20 в укрытии ТОЛЬКО врагам стрелка — uuid стрелка на кнопке Горения, data-wp-pyromaniac-attacker), module/combat/attack.mjs. Горящие укрытия: module/combat/burning-cover.mjs + module/rules/burning-cover.mjs (кнопка шаблона data-pyromaniac → igniteCoversUnderTemplate; 1d5+1 Раундов флагом на Region укрытия, подсветка цветом зоны, авто-Горение в конце Хода — hooks.mjs updateCombat)"
  },
  "flamer.core.sprayer": {
    label: "Цели, накрытые шаблоном оружия со свойством Spray от персонажа, получают −20 на бросок А для избегания попадания.",
    source: "Sprayer / Распылитель",
    reader: "module/combat/defense.mjs::_performSprayCancel — −20 к тесту на отмену попадания Spray (Acrobatics A+0), если Талант у СТРЕЛКА; uuid стрелка несёт кнопка wh-spray-cancel-btn (combat/attack-card.mjs, hooks.mjs). Полноценное Уклонение не затронуто (так сказано в книге)"
  },
  "flamer.core.torrent": {
    label: "Стреляя из огнемёта, над которым работал хотя бы 1 смену, персонаж может удвоить расход боеприпасов,",
    source: "Torrent / Поток",
    reader: "module/rules/flamer-talents.mjs (torrentActive, torrentBlastRadius, torrentMaxDistance, torrentPlacementProblem), module/combat/attack.mjs (расход ×2, torrent на карточку), module/combat/attack-card.mjs (круг Blast вместо конуса), module/hooks.mjs (.wh-place-template-btn: предел 2×Rng и прямая видимость), module/sheets/attack/talent-toggles.mjs (галочка), module/apps/craft-workshop.mjs::_markTorrentShift (смена Крафта с Tech-Use ставит флаг torrentWorkedShifts на огнемёт)"
  },
  // ── Геносемя
  "geneseed.core.blackMantle": {
    label: "Усиленный режим Меланохрома за полудействие: радиационная защита −2 ВМЕСТО −1 (итог −2, не −3) и любой урон в T от радиации (Rad X) на 1 меньше, но не ниже 1. Включается тумблером на самом Таланте — каждое переключение (в любую сторону) списывает полудействие, 1 ОД, в бою; вне боя бесплатно; без работающего Меланохрома ничего не даёт. XIX легиону (Гвардия Ворона и все её ордены) Талант НЕДОСТУПЕН — тумблер заблокирован, режим не включается и не действует. Тики фона и Состояние «Радиация» не затрагиваются; «ощущает приблизительный уровень фона» — флейвор (уровень виден в окне «Окружение» и в карточке радиации сцены)",
    source: "Black Mantle / Чёрная Мантия",
    reader: "module/rules/radiation-scene.mjs::melanochromeMode/radProtectionOf (защита −2) и radDamageAfterMelanochrome — module/combat/radiation.mjs::radDamageToCreature (урон Rad −1, мин. 1); тумблер — module/apps/black-mantle.mjs (флаг blackMantleOn на Таланте; setBlackMantleOn списывает 1 ОД через spendActionPoints, при нехватке ОД режим не меняется). НЕ моделируется: «сознательно менять цвет кожи» — флейвор. XIX легион: решение владельца 30.10.2026 — Талант недоступен (rules/radiation-scene.mjs::blackMantleAvailable по полю rad.blackMantle:false в constants/legions.mjs; setBlackMantleOn отказывает во включении, blackMantleHtml блокирует тумблер)"
  },
  "implant.melanochrome": {
    label: "Работающий Меланохром (геносемя): радиационная защита −1 (строка таблицы защиты, корбук стр. 484) — вычитается из уровня фона сцены. Оружие со свойством Rad не смягчает. У XIX легиона (Гвардия Ворона и все её ордены — Призраки Смерти, Кархародоны и др.) защиты не даёт (строка остаётся с пометкой, итог 0). НЕ моделируется: таблица возрастов Псевдо-Астартес («31–35 лет — Меланохром и Мукраноид не работают», эффекты складываются с возрастом) — это возраст аспиранта при имплантации взрослого, поля такого в схеме нет",
    source: "Имплант: Melanochrome / Меланохром (Астартес)",
    reader: "module/rules/radiation-scene.mjs::radProtectionOf/melanochromeMode — строка «Меланохром −1» (радиация сцены, module/combat/radiation-scene.mjs); исключение легиона — constants/legions.mjs::legionRadiation (поле rad: melanochromeProtects:false у XIX, mucranoidProtect:1 у XVIII — строка «Мукраноид −1» при установленном импланте)"
  },
  "implant.cageOfElderTaxiarch": {
    label: "Клеть Старца Таксиарха: любой эффект Haywire на персонажа на 2 меньше (мощность ЭМИ-поля −2 до строки таблицы). Включённая кнопкой (1⚙) — вдвое себе и обычное всем в 3 м, до следующего Хода (implant.cageOfElderTaxiarch.active)",
    source: "Имплант: Cage of Elder Taxiarch / Клеть Старца Таксиарха (core стр. 263–275)",
    reader: "module/rules/haywire-reduction.mjs::haywireImplantReduction — module/combat/damage.mjs::_applyHaywire"
  },
  "implant.cageOfElderTaxiarch.active": {
    label: "Клеть Старца Таксиарха включена (1⚙, до начала следующего Хода): ослабление Haywire себе вдвое (−4, Best.Q −6), всем в 3 м — обычное (−2/−3)",
    source: "Имплант: Cage of Elder Taxiarch / Клеть Старца Таксиарха (core стр. 263), запись с гейтом «включено»",
    reader: "module/rules/haywire-reduction.mjs::haywireImplantReduction/cageSharedAmount — module/combat/damage.mjs::_applyHaywire"
  },
  "implant.gyroscopicAnchors.stable": {
    label: "Гироскопические Якоря включены (до начала следующего Хода): штрафы за нестабильную платформу не действуют",
    source: "Имплант: Gyroscopic Anchors / Гироскопические Якоря (core стр. 263), запись с гейтом «включено»",
    reader: "module/rules/damage-talents.mjs::unstablePlatformPenalty; кнопки — module/combat/mechanicus-implants.mjs::useGyroAnchors"
  },
  "implant.cageOfElderTaxiarch.best": {
    label: "Клеть Старца Таксиарха Best.Q: эффект Haywire на 3 меньше (заменяет −2, не складывается)",
    source: "Имплант: Cage of Elder Taxiarch / Клеть Старца Таксиарха, Best.Q (запись с условием «Качество Best»)",
    reader: "module/rules/haywire-reduction.mjs::haywireImplantReduction — module/combat/damage.mjs::_applyHaywire"
  },
  "radiation.backgroundImmune": {
    label: "Иммунитет к фоновой радиации сцены (защита «иммунитет» в окне «Окружение»). Свойство оружия Rad — отдельно, записью иммунитета к Состоянию «Радиация»",
    source: "Имплант: Omnion Shield / Омнионный Щит (все Качества); его купол Best.Q — служебная Черта ауры «Купол Омнионного Щита»",
    reader: "module/rules/radiation-scene.mjs::radProtectionOf (RAD_BACKGROUND_IMMUNE)"
  },
  "geneseed.core.heroSSleep": {
    label: "Десантник может перебрасывать неудачные тесты на активацию Сус-ан мембраны и может активировать её до порога −(10+T.",
    source: "Hero's Sleep / Сон Героя", reader: "rules/death-save.mjs::susAnCriticalLimit/hasHeroSleep + sheets/tabs/death.mjs::doSusAnimation — порог −(10+T.b) и переброс провала"
  },
  "geneseed.core.letItFlow": {
    label: "Когда десантник умирает от Кровотечения, вместо этого он только получает 1 Усталости.",
    source: "Let It Flow / Пусть Льётся",
    reader: "combat/condition-death.mjs::letItFlowSaves + killByCondition(причина bleeding) — вместо смерти от Кровотечения +1 Усталости; карточка конца Хода — combat/condition-ticks.mjs. «Может сознательно не затягивать Кровотечение» не смоделировано"
  },
  "geneseed.core.memoryThief": {
    label: "Успешно использовав Омофагею, десантник может получить один из Навыков жертвы на том же уровне продвижения на I.b суток.",
    source: "Memory Thief / Вор Памяти",
    reader: "module/apps/omophagea.mjs runOmophagea/grantMemoryThiefSkill/sweepMemoryThief (кнопка Омофагеи на листе импланта; откат — hooks.mjs updateWorldTime) + rules/omophagea.mjs"
  },
  "geneseed.core.tasteTheSoul": {
    label: "Десантник получает +½ P (окр.▲) на тесты использования Омофагеи.",
    source: "Taste the Soul / Испробовать Душу",
    reader: "module/rules/situational.mjs tasteTheSoulBonus (+½ Per окр.▲, тег omophageaTest) — тест Омофагеи в module/apps/omophagea.mjs"
  },
  "geneseed.core.temperedCocoon": {
    label: "Десантник получает ещё +10 на все тесты против жара, холода и вакуума, и вместо переброса этих тестов от Мукраноида получает на них Преимуще…",
    source: "Tempered Cocoon / Закалённый Кокон",
    reader: "module/rules/situational.mjs temperedCocoonBonus (+10, теги heatTest/coldTest/vacuumTest) + module/combat/temperature-hazard.mjs rollTempHazardTest и module/combat/vacuum.mjs rollVacuumTest (сбор модификаторов, Преимущество — два броска)"
  },
  // ── Всадник
  "rider.core.defensiveRider": {
    label: "РЕАЛИЗОВАНО (wdbc-1rno.2): подвергаясь атаке верхом (не-Избирательное попадание — 'выбор' форсирован, а не диалог), персонаж забирает все такие попадания на себя вместо разбора по формуле дубль/Stand. Исключение по буке книги — против Незримой атаки (см. wp.unseen, rules/unseen-attack.mjs) редирект НЕ применяется, попадание разбирается как обычно. «Из засады»/«со спины» — честно НЕ исключены: в системе нет отдельного проверяемого флага ни для того, ни для другого (Врасплох — ручная галочка ГМа в диалоге атаки, не состояние).",
    source: "Defensive Rider / Всадник-Защитник",
    reader: "module/rules/mount.mjs::hitTarget (redirect + unseen-исключение), module/combat/mount.mjs::resolveHitAllocation (unseen приходит от кнопки), module/combat/attack-card.mjs (data-unseen на .wh-mount-hit-btn), module/hooks.mjs (.wh-mount-hit-btn — снимает data-unseen)"
  },
  "rider.core.dragonKnight": {
    label: "Если персонаж и скакун действуют в одну Инициативу, за полудействие он может пройти Survival−10,",
    source: "Dragon Knight / Драконий Рыцарь",
    reader: "module/combat/mount.mjs::dragonKnightTest — кнопка на листе Таланта (module/apps/talent-actions.mjs): полудействие, Survival−10, метка +3×Успехи на скакуне (module/rules/dragon-knight.mjs, читает module/rules/situational.mjs); снимает начало следующего Хода всадника (clearDragonKnight в module/hooks.mjs). Уклонение верхом ВСАДНИКА: module/combat/mount.mjs::resolveMountedDodge прибавляет dragonKnightEvasionBonus(скакун) к итоговому порогу."
  },
  "rider.core.hussar": {
    label: "Совершая Верховую Атаку, персонаж может потратить бонусное верховое полудействие, чтобы провести ещё одну верховую атаку по другой цели на п…",
    source: "Hussar / Гусар",
    reader: "module/combat/sabre-second-attack.mjs::armHussarSecondAttack — вторая Верховая Атака по образцу Сабли (кнопка в карточке, module/sheets/attack/dialog.mjs); Devastating (2) по Орде — module/combat/attack.mjs; по той же Орде вторая атака разрешена (sabreSecondAttackBlockReason); оружие второй атаки — выбор из рукопашного оружия персонажа (chooseHussarWeapon)."
  },
  "rider.core.ironMount": {
    label: "Получив попадание верхом (после Избеганий), персонаж может пройти Operate−10 или Survival−10,",
    source: "Iron Mount / Железный Скакун",
    reader: "module/combat/mount.mjs::ironMountTest — кнопка в карточке «Попадание верхом» (resolveHitAllocation, обработчик в module/hooks.mjs): Operate/Survival−10, ½P.b раз в Раунд (module/rules/mount.mjs::ironMountLimit). Успех — метка ironMountRedirect на всаднике: combat/damage.mjs::applyDamageToActor переносит урон той же атаки в том же Раунде на скакуна с +AP (Успехи−2) на 3+ Успехах (ironMountRedirectFor)"
  },
  "rider.core.mountSense": {
    label: "Приспособившись к ходу скакуна, оба действуют в Инициативу персонажа, а не наименьшую. Скакун получает бонус на тесты Трудного Ландшафта,",
    source: "Mount Sense / Чувство Скакуна",
    reader: "module/rules/mount.mjs::pairInitiative (Инициатива всадника) и mountSenseTerrainBonus (бонус ранга Survival тесту Трудного Ландшафта скакуна) → module/combat/mount.mjs::showMountTerrainDialog."
  },
  "rider.core.roadkill": {
    label: "Успешно проводя Напролом байком, цель всегда сбивается с ног и вместо обычного урона получает 2d10+A.b R Dmg, Pen P.b, Tearing.",
    source: "Roadkill / Переехать",
    reader: "module/combat/bulldoze.mjs::resolveBulldozeSuccess — Напролом байком: цель сбита при любой победе, кнопка урона 2d10+A.b R, Pen P.b, Tearing (module/rules/mount.mjs::roadkillDamage). «¼ смены над байком» следит стол."
  },
  "rider.core.saddleJump": {
    label: "Персонаж может Оседлать/Спешиться за свободное действие.",
    source: "Saddle Jump / Прыжок в Седло",
    reader: "module/sheets/tabs/mount-panel.mjs::hasSaddleJump → setMount/clearMount (ОД не тратится; по имени Таланта)"
  },
  "rider.core.skilledRider": {
    label: "Персонаж может перебрасывать тесты, чтобы удержаться в седле. При смерти/сбивании скакуна или байка он может пройти Survival(А)+10 (скакун)…",
    source: "Skilled Rider / Опытный Всадник",
    reader: "module/combat/mount.mjs::saddleTest — кнопка «Опытный Всадник — перебросить» в карточке «Удержаться в седле» при провале (один переброс; обработчик wh-saddle-reroll-btn в hooks.mjs; Талант опознаётся по имени через rules/mount.mjs::hasTalent). Спрыгнуть на ноги без урона — кнопка в блоке падения (fallSection → mount.mjs::skilledRiderLeap, Survival/Operate(А)+10)."
  },
  "rider.core.squire": {
    label: "Персонаж не получает штраф −10 на маневрирование за пассажира, а пассажир уменьшает свои штрафы на физические действия верхом на 10.",
    source: "Squire / Оруженосец",
    reader: "module/rules/mount.mjs::maneuverMods (нет штрафа −10 на маневрирование за пассажира) и passengerActionMod (штраф пассажира на физические действия верхом меньше на 10; Талант опознаётся по имени через hasTalent)"
  },
  "rider.core.trot": {
    label: "Двигаясь не более SPD в Ход, скакун или байк игнорируют Трудный Ландшафт и не дают штрафов на действия всадника или пассажира.",
    source: "Trot / Рысь",
    reader: "module/rules/mount.mjs::trotApplies (по имени Таланта; скорости still/half) → combat/mount.mjs::showMountTerrainDialog (тест Ландшафта не бросается) и mountRangedPenalty({rider}) → sheets/attack-dialog.mjs, sheets/tabs/mount-panel.mjs (штраф стрельбы с седла); пассажир — Рысь берётся у ведущего всадника (module/rules/mount.mjs::leadRiderOf); тот же приём снимает штраф пассажира на физические тесты (module/rules/mount.mjs::passengerTestMod → situational.passenger)"
  },
  "rider.core.unstoppableCharge": {
    label: "Когда персонаж верхом совершает Натиск, его рукопашные атаки (но не атаки скакуна/лезвий байка) получают Felling (½WS.b (окр.▲)).",
    source: "Unstoppable Charge / Неостановимый Натиск",
    reader: "module/rules/melee-talents.mjs::unstoppableChargeFelling — module/combat/attack.mjs (Felling ½WS.b верхом на Натиске, по Базе ЭТОЙ атаки; строка 🐎 в карточке)"
  },
  // ── Разбойник
  "rogue.core.backstab": {
    label: "РЕАЛИЗОВАНО (wdbc-1rno.2): попадание Избирательной атакой ножом при unseen=true (wp.unseen/Сокрытая Угроза) удваивает базовые кубики урона. Честная граница: «весь Ход вне поля зрения цели» (общее книжное условие Незримого, стр. 32) в системе не считается геометрией/временем — сработает только когда Незримость атаки пришла ИЗВЕСТНЫМ движку источником, не голой позицией.",
    source: "Backstab / Удар в Спину",
    reader: "module/rules/unseen-talents.mjs (hasBackstab/isKnifeWeapon), module/combat/attack.mjs (backstabDoubled → wp.doubleDice), module/combat/weapon-properties.mjs::applyDamageDiceMods (doubleDice), module/combat/attack-card.mjs (Удар в Спину: ×2 кубика — подпись в карточке)"
  },
  "rogue.core.bladeJuggler": {
    label: "Вооружённый ножом с пустой рукой, раз в Ход за ментальное свободное действие персонаж проходит против противника Deceive(WS)+0 vs Awareness(…",
    source: "Blade Juggler / Жонглер Клинком",
    reader: "module/apps/talent-actions.mjs (кнопка на листе Таланта) → module/combat/blade-juggler.mjs::startBladeJuggler (нож + пустая рука + раз в Ход; встречный тест Deceive(WS) vs Awareness(P) через techniques.mjs::_showContestDialog) → rules/rogue-talents.mjs (markBladeJuggler: штраф = Успехи победы × 5); module/combat/attack.mjs (метка на цели снимается следующей атакой ножом по ней, штраф вычитается из порога Уклонения и Парирования); module/hooks.mjs (clearBladeJuggler в начале Хода). «Успехи» читаются как Успехи победы; занятая рука — подсказка; читается по имени Таланта и по этому ключу"
  },
  "rogue.core.blindside": {
    label: "РЕАЛИЗОВАНО ЧАСТИЧНО (wdbc-1rno.2): кнопка на предмете метит текущую цель (game.user.targets), гейт «раз в Ход». Следующая атака НОЖОМ по помеченной цели получает wp.unseen=true (module/combat/attack.mjs). НЕ проверяются движком: «численное преимущество» (нет примитива подсчёта своих/чужих в радиусе) и сам встречный тест Stealth(A) vs Awareness(P) — ни один диалог не поддерживает встречный тест ПРОТИВ произвольной выбранной цели прямо с листа (opposedAuto — для делегирования СВОЕГО теста, не то же самое). Тот же уровень доверия столу, что у ручной галочки «Врасплох».",
    source: "Blindside / Из Слепой Зоны",
    reader: "module/rules/unseen-talents.mjs (isBlindsideMarked/markBlindside/consumeBlindsideMark/blindsideUsedThisTurn/clearBlindsideUse), module/combat/attack.mjs (blindsideActive → wp.unseen, consume), module/hooks.mjs (clearBlindsideUse на начале Хода); пак-предмет: kind:\"script\" blindside-mark"
  },
  "rogue.core.closeQuarters": {
    label: "Если персонаж вооружён ножом, кулаками, когтями и/или пистолетом, противники, начавшие Ход в рукопашной с ним,",
    source: "Close Quarters / Бой Вплотную",
    reader: "module/rules/rogue-talents.mjs::closeQuartersMod (цель вооружена ножом/кулаками/когтями/пистолетом) → module/sheets/attack/mods.mjs (строка-галочка окна атаки: −10 при Rng оружия нападающего больше 2 и снятие +5 «более длинное оружие»). Условие «начал Ход в рукопашной с носителем» — галочка (по умолчанию снята, решение владельца); читается по имени Таланта и по этому ключу"
  },
  "rogue.core.coupDeGrace": {
    label: "Вооружённый ножом в любом хвате, или мечом/копьём в Ближнем Хвате, и попадая по сочленениям/глазам Оглушённой или Лежащей цели,",
    source: "Coup de Grace / Ку де Гра",
    reader: "module/rules/rogue-talents.mjs::coupDeGraceActive → module/combat/attack.mjs (coupDeGrace: урон попадания ×2 — тот же множитель, что у Беспомощной цели; без автопопадания): нож в любом хвате, меч/копьё в хвате Бл, цель Оглушена или Лежит, прицел — Сочленение/Шея или Глаз; читается по имени Таланта и по этому ключу"
  },
  "rogue.core.knifeFighter": {
    label: "Персонаж может перебрасывать броски на урон от ножей, а ножи, наносящие d10 урона, в его руках получают свойство Extreme (9).",
    source: "Knife Fighter / Боец на Ножах",
    reader: "module/combat/attack.mjs _executeAttackRoll() — wp.extremeThreshold снижается до 9 для ножа (isKnifeWeapon) с d10 в формуле урона. «Перебрасывать броски на урон» — module/rules/damage-reroll.mjs (пункты «Перебросить урон» в меню Очков карточки атаки, module/hooks.mjs; каждое попадание — один раз)."
  },
  "rogue.core.razorSEdge": {
    label: "Если Инициатива персонажа выше, чем у цели, при использовании ножей он добавляет разницу в Инициативе к Dmg (максимум +10;",
    source: "Razor's Edge / На Лезвии Бритвы",
    reader: "module/rules/rogue-talents.mjs::razorsEdgeBonus (+разница Инициатив, макс. +10, в плоскую прибавку урона — в Пробитие не идёт) и razorsEdgeEvasionHits → module/combat/attack.mjs (flatBonus; evasionHits) → module/combat/attack-card.mjs::defenseSection (кнопкам Избегания — «столько попаданий, сколько Успехов атаки» при одиночном ударе ножа по более медленной цели). Инициатива — брошенная в активном бою, иначе system.initiative; читается по имени Таланта и по этому ключу"
  },
  "rogue.core.ridingTheMomentum": {
    label: "Персонаж может совершать Уклонение (но не Парирование) со штрафом −10 после Полной Атаки кулаками или ножами в любой комбинации.",
    source: "Riding the Momentum / В Ногу с Моментом",
    reader: "module/rules/full-attack-lock.mjs::physicalAvoidanceVerdict (метка fullAttackLock после Полной Атаки, «лёгкая» — только кулаки/ножи) → module/combat/full-attack-lock.mjs + module/combat/defense.mjs::_performDodge (Уклонение со штрафом −10 в порог и подпись; Парирование остаётся запрещённым); метку ставит module/combat/attack.mjs, гасит rules/turn-flags.mjs; читается по имени Таланта и по этому ключу"
  },
  "rogue.core.sabotage": {
    label: "Персонаж может совершать ножом Избирательные атаки по оружию противника (−10 тяжёлое, −20 винтовки и рукопашное Л+П,",
    source: "Sabotage / Саботаж",
    reader: "module/rules/rogue-talents.mjs (sabotageAimEntries, sabotagePenalty, sabotageEffectKind, sabotageProfileChoices) → module/sheets/attack-dialog.mjs (цели прицела «Оружие цели: …» со штрафом по классу оружия цели) → module/combat/attack.mjs (sabotageOn: урона существу нет, hitLocLabel — оружие) → module/combat/sabotage.mjs (кнопка на карточке после попадания: стрелковое — Клин system.jammed; электрическое рукопашное — отключение тем же признаком до Расклина; комбинированное — выбор профиля) → module/sheets/sheet-helpers.mjs (Клин показывается и у рукопашного) → module/socket-handlers.mjs (сокет itemUpdate пропускает system.jammed=true и метки Саботажа); нож в оружии — combat/clear-jam.mjs (вынуть полудействием), питание лентой/кабелем — fedByLine (+20) и combat/reload.mjs (подсоединить заново); читается по имени Таланта и по этому ключу"
  },
  "rogue.core.streetFighting": {
    label: "Нанося Критические Эффекты ножом или кулаками (от Отрицательных Ран или Экстремального Урона),",
    source: "Street Fighting / Уличный Боец",
    reader: "module/rules/rogue-talents.mjs::criticalEffectFlatBonus (+½WS.b окр.▲, макс. +5; нож и кулаки) → module/combat/attack.mjs::rollExtremeDamage (Экстремальный урон) и module/combat/damage.mjs (Критический урон от Отрицательных Ран): прибавка к уровню строки таблицы Критических Эффектов, Раны не меняются; читается по имени Таланта и по этому ключу"
  },
  // ── Крафт
  "craft.core.fabricator": {
    label: "Персонаж удваивает бонусы от инструментов на тесты Крафта и ремонта. Механизировано (3-3a64) для Крафта в Мастерской: положительный модификатор инструментов ×2 (штраф за плохие инструменты не удваивается), только в режиме Крафт, не Исследование. Часть «и ремонта» не сделана — ремонта в Мастерской нет",
    source: "Fabricator / Фабрикатор",
    reader: "module/rules/craft-advantage.mjs fabricatorToolMod() — module/apps/craft-workshop.mjs _resolve"
  },
  "craft.core.hecatoncheires": {
    label: "Персонаж уменьшает время смены для Крафта/ремонта/обслуживания со стандартных 8 часов на 30 минут за каждый утилитарный мехадендрит или допо…",
    source: "Hecatoncheires / Гекатонхейр",
    reader: "module/rules/mechadendrites.mjs::craftShiftHours — длина смены 8 ч −0,5 за утилитарный дендрит/лишнюю руку (≥2 ч) строкой на карточке смены Мастерской Крафта (apps/craft-workshop.mjs)"
  },
  "craft.core.journeyman": {
    label: "Преимущество крафтеру от ассистента-Подмастерья — ИСПРАВЛЕНО (wdbc-1rno): раньше был честный флаг без проверки, теперь Мастерская Крафта несёт assistantId (реальная ссылка на актора) — hasJourneyman(assistantActor) читает его настоящий инвентарь Талантов.",
    source: "Journeyman / Подмастерье",
    reader: "module/rules/craft-advantage.mjs (effectiveDiceMode/hasJourneyman), module/apps/craft-workshop.mjs::_rollShift"
  },
  "craft.core.juryRigging": {
    label: "Персонаж может починить поломку, обычно требующую до ½ смены, за одно полное действие, но уменьшает Качество предмета/машины на 1.",
    source: "Jury Rigging / На Честном Слове",
    reader: "module/rules/jury-rigging.mjs + module/combat/weapon-repair.mjs::juryRigWeapon/fullRepairJuryRigged — кнопки на вкладке БОЙ (sheets/tabs/combat.mjs); поломка на Крит. Провале — combat/attack.mjs"
  },
  "craft.core.locum": {
    label: "Занимаясь Крафтом/ремонтом в мастерской, где проработал хотя бы месяц, персонаж за одну смену делает двойную работу (два теста,",
    source: "Locum / Локум", reader: ""
  },
  "craft.core.prototyping": {
    label: "При Крафте уже создававшихся предметов персонаж перебрасывает тесты Крафта (делал в таком же Качестве), мультипликатор Банка от Качества вдвое (делал в Качестве хотя бы на 1 ниже: Good.Q ×2, Best.Q ×7) и не получает −20 на Улучшение предмета, что создал сам или ассистировал. Механизировано (3-3a64): Мастерская пишет на крафтера журнал «что создано и в каком Качестве» (флаг craftedItems) при готовом проекте-создании. «Тот же предмет» узнаётся по НАЗВАНИЮ проекта (решение дизайна — книга предмет не определяет); безымянный проект не запоминается. Переброс = лучший из двух кубиков смены (умолчание переброса в системе). Ассистенты помечаются только именованные (assistantId), безымянные — число без памяти",
    source: "Prototyping / Прототипирование",
    reader: "module/rules/craft-memory.mjs (журнал, prototypingFor) + module/rules/craft-advantage.mjs prototypingEffects()/effectiveDiceMode — module/apps/craft-workshop.mjs _resolve (Банк, −20), _rollShift (переброс), _rememberCrafted (запись), constants/craft.mjs bankFor(halveMult)"
  },
  "craft.core.safetyPrecautions": {
    label: "Персонаж не теряет Успехи из банка от Критических Провалов на тесты Крафта, а ассистируя другим — те теряют только 1 Успех. Механизировано (19.11.2026): Мастерская снимает за Критический Провал смены 5–15 Успехов (поле проекта «Потеря за Крит. Провал», решение ГМа, по умолчанию 10); Талант у крафтера — потеря 0, у именованного ассистента — 1. Только Крафт, не Исследование",
    source: "Safety Precautions / Техника Безопасности",
    reader: "module/rules/craft-advantage.mjs craftCritLoss() — module/apps/craft-workshop.mjs::_rollShift"
  },
  "craft.core.slowShift": {
    label: "+30 и Преимущество за +4ч смены механизировано (wdbc-u0by) — галочка в Мастерской Крафта, видна владельцу Таланта. Сами +4ч на слово стола, время нигде не тикает",
    source: "Slow Shift / Медленная Смена",
    reader: "module/rules/craft-advantage.mjs (slowShiftBonus/effectiveDiceMode), module/apps/craft-workshop.mjs::_rollShift"
  },
  "craft.core.stableBuild": {
    label: "Персонаж может потратить ½ смены работы (без теста), чтобы убрать у предмета в процессе Улучшения обычные штрафы на работу с ним,",
    source: "Stable Build / Стабильная Сборка", reader: "ПРАВИЛО СТОЛА (решено за столом 29.11.2026, справка Аудита 04.12.2026; причина исправлена 05.12.2026): штрафов у предмета в процессе Улучшения система не ведёт — снимать нечего; ½ смены без теста отмечается за столом."
  },
  "craft.core.workaholic": {
    label: "Персонаж не получает штрафы за занятие одним и тем же Крафтом несколько смен подряд. Механизировано (3-3a64): штраф −30 галочки «Монотонная работа» в Мастерской с владельца снят (смена Крафта, а в Обучении — тест самого учителя/ученика с Талантом). Сама галочка по-прежнему на слове стола — система не считает, сколько смен подряд одно и то же",
    source: "Workaholic / Трудоголик",
    reader: "module/rules/craft-advantage.mjs monotonyPenalty() — module/apps/craft-workshop.mjs _rollShift, _finishTrainingCourse"
  },
  // ── Оккультист
  "occultist.core.brainwashing": {
    label: "Потратив смену работы и пройдя Interrogate+0 vs W+0 против жертвы, персонаж может заставить её добровольно поучаствовать в одном ритуале (ка…",
    source: "Brainwashing / Промывка Мозгов", reader: "module/combat/ritual-talents.mjs::useBrainwashing — встречный Interrogate vs W, доброволец отмечается на карточке ритуала (apps/ritual-cast.mjs)"
  },
  "occultist.core.divineMask": {
    label: "Потратив 15 минут и Очко Бесчестия, персонаж на Cor.b часов считается имеющим покровительство одного из Богов для ритуалов и демонического в…",
    source: "Divine Mask / Божественная Маска", reader: "module/rules/ritual-talents.mjs::divineMaskGod ← apps/ritual-cast.mjs::autoSummonMods (покровительство на Cor.b часов), +1d5 Порчи — ritualCostSection"
  },
  "occultist.core.dominator": {
    label: "Преимущество на тест Владычества (R.type===\"dominion\", roll×2+keepBest, module/rules/dominator.mjs) — авто, кнопка «Провести ритуал» без доп. диалога.",
    source: "Dominator / Покоритель", reader: "module/apps/ritual-cast.mjs::castRitual"
  },
  "occultist.core.eruditeInfernal": {
    label: "Персонаж игнорирует штрафы за недостаточные знания о призываемом или покоряемом демоне в модификаторах Призыва.",
    source: "Erudite-Infernal / Эрудит-Инфернал",
    reader: "module/apps/ritual-cast.mjs::ritualThreshold (гейт — module/rules/occultist-talents.mjs::hasEruditeInfernal, гасит littleKnown/nothingKnown/falseKnow в RITUAL_SUMMON_MODS)"
  },
  "occultist.core.fallbacks": {
    label: "Персонаж может вовлечь в ритуал до ½ I.b (окр.▲) запасных ассистентов (без бонуса). Запасной может заменить выбывшего основного. При провале ритуала главный ритуалист может убить одного запасного, чтобы проигнорировать срыв или провести тест на ритуал ещё раз в следующий Ход (не считается перебросом). РЕАЛИЗОВАНО (Sahara fallbacks-instructor, 30.10.2026): ассистенты ритуала — список акторов с ролями «основной/запасной». Не автоматизировано: сам «срыв от внешних факторов» (раздел «Срыв Ритуала») в системе не моделируется — перехватывается только провал на броске закрепления; «убить» запасного система не исполняет (актор остаётся живым, ГМ решает); «повторить в следующий Ход» — подпись в карточке (лимита попыток ритуала в книге и в системе нет, нечего обходить); цену ошибки (Отвращение Варпа, Феномен) оно ГАСИТ так же, как «игнорировать срыв» (решение владельца 30.10.2026).",
    source: "Fallbacks / Запасные Планы",
    reader: "module/rules/ritual-assistants.mjs (maxReserveAssistants, setAssistantRole, reserveVictims) ← module/apps/ritual-cast.mjs (ritualThreshold — запасной без бонуса; castRitual — вопрос chooseFallbackSacrifice на провале) ← module/sheets/ritual-cast-dialog.mjs (список ассистентов); включатель — module/rules/occultist-talents.mjs::hasFallbacks"
  },

  "occultist.core.gloriousPurpose": {
    label: "При использовании демонического оружия персонаж может использовать свой Inf вместо W или F для всех тестов против демона.",
    source: "Glorious Purpose / Славное Назначение",
    reader: "module/rules/occultist-talents.mjs::gloriousPurposeBonus (rollBonus-приём разницы Inf−char, через rules/sources.mjs registerRuleSource) — ТОЛЬКО тесты char:wp/char:fel (прямая характеристика, resolve-test.mjs::effectAppliesTo). Навыки, основанные на W/F (Scrutiny, Intimidate и т.п.) эту разницу не подхватывают — честно не покрыто, книжное «все тесты против демона» шире одной записи реестра."
  },
  "occultist.core.infernalMaster": {
    label: "Персонаж может использовать Forbidden Lore (Daemons)(W) вместо Command в тестах командования демонами, демонхостами, демоническими машинами и Одержимыми с доминирующей личностью демона. Его Миньоны-демоны получают +10 Лояльности.",
    source: "Infernal Master / Инфернальный Владыка",
    reader: "module/rules/minion-build.mjs::minionLoyalty (+10 Лояльности группе daemon, тот же приём, что Beloved Leader) и module/rules/occultist-talents.mjs::infernalMasterCommandBonus (rollBonus-приём разницы FL(Daemons)(W)−Command, через rules/sources.mjs). Цель — module/rules/predicates.mjs::isDaemonActor (тип актора daemon/demonPrince или Черта Daemonic) — «демонхост»/«демоническая машина»/«Одержимый с доминирующей личностью» своих отдельных признаков в системе не имеют, покрыты ровно тогда, когда у конкретного актора есть Daemonic."
  },
  "occultist.core.instructor": {
    label: "Персонаж может потратить 8 часов на подготовку к ритуалу, чтобы снизить требования к ассистентам на 1 уровень продвижения нужных Навыков (убирая требование на +0). Подготовка требуется каждый раз. РЕАЛИЗОВАНО (Sahara fallbacks-instructor, 30.10.2026): галочка «Инструктор: 8 ч подготовки» в диалоге ритуала (только у носителя Таланта, не переносится между бросками) переоценивает каждого ассистента-актора по assistReq с рангом Навыков на ступень ниже; «Знает» снимается совсем. Затрагивает ТОЛЬКО записи reqSkill — раса/характеристики/Таланты ассистента не смягчаются. 8 часов подготовки двигают Календарь сами при броске ритуала (helpers/world-clock.mjs; у игрока — просьба ГМу).",
    source: "Instructor / Инструктор",
    reader: "module/rules/ritual-assistants.mjs::loweredReqGroups (+ assistantQualifies) ← module/apps/ritual-cast.mjs::ritualThreshold (instructorPrepared) ← module/sheets/ritual-cast-dialog.mjs (галочка #rit-instructor); включатель — module/rules/occultist-talents.mjs::hasInstructor"
  },

  "occultist.core.ritePuzzler": {
    label: "Персонаж может добывать ритуалы, требующие Записи, как если бы их Редкость была на 1 ниже. На месте проведения ритуала с его следами он может пройти I−20, чтобы выучить ритуал (I+0, если присутствовал на нём). ПОДТВЕРЖДЕНО ЧЕСТНОЙ ЗАГЛУШКОЙ (независимое ревью, 19.10.2026): module/rules/occultist-talents.mjs::ritePuzzlerLearnMod верно считает модификатор (I−20/I+0), но его результат нигде в module/ не читается — ни кнопки, ни подсказки на листе. Сам предмет-ритуал система не привязывает к «следам» на месте, получение ритуала уже ничем не гейтится (sheets/tabs/rituals.mjs::activateRitualListeners, «＋» открывает Обозреватель без проверок) — тест и перенос числа ведёт стол сам, функция — справочный расчёт, не автоматизация. Редкость −1 при добыче РЕАЛИЗОВАНА (25.10.2026): тест «Достать снаряжение» считает Редкость Записи ритуала (system.record) на 1 ниже.",
    source: "Rite Puzzler / Разгадыватель Ритуалов",
    reader: "ЧАСТИЧНО: module/rules/requisition.mjs::rarityShifts — Редкость Записи −1 при добыче реквизицией (module/apps/requisition.mjs); I−20/I+0 — справочный расчёт module/rules/occultist-talents.mjs::ritePuzzlerLearnMod"
  },
  "occultist.core.scapegoat": {
    label: "Потратив смену работы на ритуальную подготовку другого разумного существа для определённого ритуала, при Успехе цена или цена ошибки, применявшиеся бы к ритуалисту, применяются к этой жертве.",
    source: "Scapegoat / Козёл Отпущения", reader: "module/rules/ritual-talents.mjs::scapegoatFor ← apps/ritual-cast.mjs::ritualCostSection (цена ритуала ложится на жертву)"
  },
  "occultist.core.warprod": {
    label: "Персонаж делает все броски на цену ритуала 2 раза, выбирая один. Ассистируя, главный ритуалист не может переносить на него цену ритуала/провала без его согласия.",
    source: "Warprod / Варпоотвод", reader: "module/apps/ritual-cast.mjs::warprodD100 и ritualCostSection — кубики цены и цены ошибки бросаются дважды, берётся меньший"
  },
  // ── Внимательность
  "awareness.core.analyticalEye": {
    label: "Реализовано (сверка главы 3, решение владельца 17.10.2026): в окне теста Awareness у носителя галочка «Аналитический Взгляд: осмотр не свободным действием» — переключает «Бросок с:» на I (при снятии возвращает прежнюю Характеристику); при Успехе Успехи теста удваиваются (до Ассистентов), на карточке строка (rules/awareness-talents.mjs, sheets/actor-sheet.mjs). НЕ покрыто: свободное ли это действие — решает игрок галочкой; порядок «×2 до Ассистентов и до прибавок Воролова/Службы Безопасности» — допущение, книга порядок не называет.",
    source: "Analytical Eye / Аналитический Взгляд",
    reader: "module/rules/awareness-talents.mjs (правило-галочка, awarenessTalentDegrees); module/sheets/actor-sheet.mjs (data-set-char, Успехи ×2); module/rules/roll-mods.mjs, module/rules/resolve-test.mjs (setChar)"
  },
  "awareness.core.blindFighting": {
    label: "Реализовано (сверка главы 3): Избегание Незримых рукопашных атак с −20 сделано раньше (wdbc-1rno.2, rules/unseen-talents.mjs). Штрафы вдвое: в окне рукопашной атаки (и безоружной) Ослеплён −30 → −15, Тьма −20 → −10, Дым/туман −10 → −5 (sheets/attack/mods.mjs, sheets/attack-dialog.mjs); на тестах WS Ослеплённого (Парирование) −30 → −15 (rules/awareness-talents.mjs). Awareness/Scrutiny/Survival Ослеплённого Талант не смягчает. НЕ покрыто: Уклонение (A) от рукопашных атак — штрафов слепоты у него в системе нет, делить нечего; Слабый свет в рукопашной и так без штрафа.",
    source: "Blind Fighting / Бой Вслепую",
    reader: "module/rules/unseen-talents.mjs (hasBlindFighting), module/combat/attack.mjs (blindFightingBypass → −20 в dodgeMod/parryMod, unseenDetected=true); module/sheets/attack/mods.mjs, module/sheets/attack-dialog.mjs (штрафы вдвое в рукопашной); module/rules/awareness-talents.mjs (WS-тесты Ослеплённого)"
  },
  "awareness.core.blindsight": {
    label: "Реализовано (сверка главы 3, решение владельца 17.10.2026): без шлема — нет экипированной брони с AP головы, либо у силовой брони шлем снят — носитель считается имеющим альтернативные чувства: штрафы Ослепления не действуют (тесты, окно атаки, Трудный Ландшафт, «атаки по ослеплённому Незримые»; rules/predicates.mjs::blindsightActive, rules/blindness.mjs, rules/library/conditions.mjs). В шлеме — как обычный Ослеплённый. НЕ покрыто: дальность P.b / 3×P.b м (система дальность чувств не меряет), «глаза закрыты» отдельно не различается, круговой обзор токена (угол sight в самом токене) настраивается вручную.",
    source: "Blindsight / Слепое Зрение",
    reader: "module/rules/predicates.mjs (helmetWorn, blindsightActive); module/rules/blindness.mjs (hasAlternativeSenses); module/rules/library/conditions.mjs (conditions.blinded.altSenses)"
  },
  "awareness.core.heightenedSenses": {
    label: "Реализовано (сверка главы 3, решение владельца 17.10.2026): в окне теста Awareness и Scrutiny галочка «Усиленные Чувства (чувство) +10» на каждое чувство, выбранное при покупке (rules/awareness-talents.mjs::heightenedSensesOf). Связан ли тест с этим чувством — решает игрок. НЕ покрыто: тесты других Навыков и Характеристик — по решению владельца только Awareness и Scrutiny; бонус Зрения к BS не даётся (галочки на атаке нет).",
    source: "Heightened Senses / Усиленные Чувства",
    reader: "module/rules/awareness-talents.mjs (heightenedSensesOf, awarenessTalentRules)"
  },
  "awareness.core.lightSleeper": {
    label: "Спящий персонаж с Талантом в тестах P и Awareness считается бодрствующим.",
    source: "Light Sleeper / Чуткий Сон", reader: "module/rules/library/conditions.mjs — conditions.asleep (−30 к тестам от P у спящего, lacksTrait Light Sleeper)"
  },
  "awareness.core.lipReading": {
    label: "Не смоделировано (сверка главы 3): чтение по губам — повествование, тесты обычно не нужны, а когда ГМ их просит, это обычный тест Awareness без особых последствий. Автоматизировать нечего.",
    source: "Lip Reading / Чтение По Губам", reader: "ПРАВИЛО СТОЛА (решено за столом 29.11.2026, справка Аудита 04.12.2026): чтение по губам — повествование, считает ГМ."
  },
  "awareness.core.securityDetail": {
    label: "Реализовано (сверка главы 3): в окне теста Awareness галочка «Служба Безопасности: …»; при Успехе и броске P добавляется +1 Успех (Unnatural P +2 даёт ⌊2/2⌋; с уже имеющимся Unnatural считается разница), на карточке строка (rules/awareness-talents.mjs). Если бросали не P — Успехи не добавляются. НЕ покрыто: сами +2 к Бонусу P (на Успехи этого теста они больше ни на что не влияют); что ищут — решает игрок.",
    source: "Security Detail / Служба Безопасности",
    reader: "module/rules/awareness-talents.mjs (awarenessTalentRules, awarenessTalentDegrees); module/sheets/actor-sheet.mjs"
  },
  "awareness.core.sentry": {
    label: "Преимущество на Awareness механизировано (wdbc-u0by, kind:\"reroll\") — появляется опциональной радиокнопкой в ЛЮБОМ тесте Awareness (тот же честный принцип самоподтверждения, что у всех перебросов Локусов): условие «как свободное действие» не проверяется программно, решает игрок/стол",
    source: "Sentry / Часовой",
    reader: "module/rules/item-rules.mjs (kind:\"reroll\" → опциональный переброс в диалоге теста)"
  },
  "awareness.core.sixthSense": {
    label: "РЕАЛИЗОВАНО (wdbc-1rno.2): кнопка «потратить Очко Бесчестия» в карточке атаки, доступна пока Незримая атака заблокирована (unseenLocked) — тратит 1 Очко, снимает блок Уклонения/Парирования ЭТОЙ атаки и ставит персистентный флаг (Избегание Незримых атак до начала следующего Хода).",
    source: "Sixth Sense / Шестое Чувство",
    reader: "module/rules/unseen-talents.mjs (hasSixthSense), module/combat/attack.mjs (sixthSenseBypassAvailable), module/combat/attack-card.mjs (кнопка wh-unseen-bypass-btn), module/combat/unseen-attack.mjs (_performUnseenBypass, persistent:true), module/hooks.mjs (обработчик)"
  },
  "awareness.core.taster": {
    label: "Реализовано (сверка главы 3): в окне теста Awareness две галочки — «Дегустатор: распознать яд на нюх» +20 и «… на вкус» +40 (rules/awareness-talents.mjs). Что тест именно на распознание яда и каким чувством, решает игрок; с Усиленными Чувствами (Обоняние/Вкус) галочки складываются. НЕ покрыто: «безопасно сплюнуть» и оценка качества еды (обычный Awareness (P)+0) — повествование.",
    source: "Taster / Дегустатор",
    reader: "module/rules/awareness-talents.mjs (awarenessTalentRules)"
  },
  "awareness.core.thiefcatcher": {
    label: "Реализовано (сверка главы 3): в окне теста Awareness галочка «Воролов: …»; при Успехе к Успехам добавляется ½ P.b, округляя вверх, на карточке строка (rules/awareness-talents.mjs::awarenessTalentDegrees). Маскировка это, толпа или Sleight of Hand — решает игрок.",
    source: "Thiefcatcher / Воролов",
    reader: "module/rules/awareness-talents.mjs (awarenessTalentRules, awarenessTalentDegrees); module/sheets/actor-sheet.mjs"
  },
  // ── Арсенал
  "arsenal.core.ancientWarrior": {
    label: "Персонаж уменьшает Редкость всего Легион снаряжения на 1 и получает +10 на все социальные взаимодействия с обладателями этого Таланта и Косм…",
    source: "Ancient Warrior / Древний Воин",
    reader: "ЧАСТИЧНО: module/rules/minion-build.mjs::minionLoyalty — +10 Лояльности Миньонам с system.isAstartes; module/rules/requisition.mjs::rarityShifts — «−1 Редкость» снаряжения со свойством Legion (оружие) либо галочкой system.legion (броня, снаряжение, инструмент, боеприпас, щит) в тесте «Достать снаряжение» (module/apps/requisition.mjs); +10 соц. взаимодействиям с носителями Таланта и Космодесантниками Хаоса — module/rules/social-talents.mjs::isAncientWarriorPartner (токен-цель из фракции traitor-legions/Астартес-Хаос/носитель Таланта либо выбор собеседника в окне броска, rules/social-faction.mjs)"
  },
  "arsenal.core.armourTraining": {
    label: "Персонаж увеличивает Max.A этого вида брони на 10 и уменьшает её штраф к А на 5 (если есть).",
    source: "Armour Training / Тренировка в Броне",
    reader: "module/rules/armour-training.mjs — hasArmourTraining/armourTrainingAgilityBonus/armourTrainingPenaltyReduction (читает system.specialization купленного Таланта, как Melee/Weapon Training). Max.A: module/combat/armor-mods.mjs — armorAgilityCap. Штраф к A: новое поле module/data/item/armor.mjs::agilityPenalty (стр. 235 «Terminator Aegis» — отдельное число от Max.A, схема его раньше не хранила), вычитается в module/rules/character.mjs — armorCharBonus.ag. Специализация «экзотическая» не имеет соответствующего system.armorType в данных пака (нет предметов armorType:\"exotic\") — честно никогда не сработает; armorType \"mesh\"/\"aspect\" книжный список специализаций этого Таланта не упоминает вовсе."
  },
  "arsenal.core.cursedHeirloom": {
    label: "Персонаж может выбрать получить одно оружие с Редкостью до 4. Оно не может быть уничтожено (в т.ч.",
    source: "Cursed Heirloom / Проклятое Наследство",
    reader: "kind:\"script\" на самом предмете (grantCursedHeirloom, module/apps/cursed-heirloom.mjs) — выбор оружия до R4 Обозревателем компендиумов, бросок d5 (module/rules/cursed-heirloom.mjs), проклятье записывается текстом на созданный предмет (flags.warhammer-dbc.cursedHeirloom). «Не может быть уничтожено»/«всегда возвращается» — текст, системе нечему противостоять (нет теста на уничтожение снаряжения). Честно НЕ реализован механический ТРИГГЕР ни одного из пяти проклятий — ни одно не имеет готового хука (переброс-движок системы весь добровольный, не принудительный; трата Очков Бесчестия идёт минимум тремя разными путями в apps/infamy-points.mjs; реакция по радиусу на чужой Крит-Промах и вынужденная атака по трупу нигде в системе не смоделированы) — отыгрывается столом по тексту на предмете."
  },
  "arsenal.core.excessiveWealth": {
    label: "Персонаж получает +10 на тесты Inf для получения снаряжения и тесты Commerce, если тратит время и ресурсы для демонстрации своего богатства…",
    source: "Excessive Wealth / Чрезмерное Богатство",
    reader: "module/rules/requisition-talents.mjs::requisitionTalentRules — галочка +10 в тесте «Достать снаряжение» (module/apps/requisition.mjs) и в тесте Commerce; прибавку сверх +10 по решению ГМа вписывают вручную в «Модификатор»"
  },
  "arsenal.core.exoticWeaponTraining": {
    label: "Берясь за экзотическое оружие без Таланта на владение им, персонаж получает −20 на соответствующие тесты WS/BS.",
    source: "Exotic Weapon Training / Экзотическая Оружейная Тренировка",
    reader: "module/rules/weapon-training.mjs — weaponTrainingPenalty(weaponType:\"exotic\"), подключено в module/sheets/attack-dialog.mjs. Специализация (имя конкретного экзотического оружия/группы — «Sonic», «Rad» и т.п.) сверяется ЭВРИСТИКОЙ — подстрокой в названии предмета, не точным совпадением категории, как у Melee/Weapon Training: в схеме weaponType:\"exotic\" нет отдельного поля-тега под эту специализацию, подстрока в названии — единственная рабочая связка. Может ошибочно не сработать на предмете с нетипичным названием."
  },
  "arsenal.core.giantSArms": {
    label: "Нося силовую броню, персонаж может использовать оружие и снаряжение Легиона без обычных штрафов.",
    source: "Giant's Arms / Оружие Гигантов",
    reader: "module/rules/legion-fit.mjs — legionAttackPenalty(ignoresHandFit), GIANTS_ARMS_FLAG, wearsPowerArmour(actor); подключено в module/sheets/attack-dialog.mjs. В отличие от weapon.oversizedIgnoreSizeStrength снимает все три слагаемых штрафа разом, только пока броня НАДЕТА (equipped, включённость armorType:\"power\" роли не играет — книга говорит «нося»). Снаряжение Легиона (не только оружие) система свойством Legion не считает вовсе — только атаки, это честный дополнительный пробел книжного текста."
  },
  "arsenal.core.lordOfWar": {
    label: "Персонаж уменьшает Редкость всего Экзотического снаряжения и Кибернетики на 1 и получает +20 на тесты Inf для получения снаряжения и тесты C…",
    source: "Lord of War / Повелитель Войны",
    reader: "module/rules/requisition.mjs::rarityShifts — Редкость Экзотики и всей имплант-техники (Кибернетика, Бионика, Псибернетика, Механикус, Скитарии) −1 при реквизиции; module/rules/requisition-talents.mjs::requisitionTalentRules — +20 (авто в «Достать снаряжение» при Редкости 0 и ниже и Количестве 1001+, галочкой в тесте Commerce)"
  },
  "arsenal.core.meleeTraining": {
    label: "Если персонаж не владеет этим Талантом для выбранного оружия, он может использовать только Обычную Атаку как приём,",
    source: "Melee Training / Рукопашная Тренировка",
    reader: "module/rules/weapon-training.mjs::meleeTrainingStatus — читает по ИМЕНИ Таланта и system.specialization, не по этому capabilityKey; module/sheets/attack-dialog.mjs (предупреждение, не запрет — см. план «Таланты Арсенал»)"
  },
  "arsenal.core.weaponTraining": {
    label: "Персонаж может использовать всё оружие классов выбранной специализации без штрафов. Без Таланта на владение — штраф −20 на соответствующие т…",
    source: "Weapon Training / Оружейная Тренировка",
    reader: "module/rules/weapon-training.mjs::weaponTrainingPenalty — читает по ИМЕНИ Таланта и system.specialization, не по этому capabilityKey; «настоящие» экзотические предметы (weaponType:\"exotic\") не проверяются (нет доп. данных)."
  },
  // ── Скорость
  "speed.core.breacher": {
    label: "Реализовано (сверка главы 3, решение владельца 17.10.2026): пункт «Прорыв» в меню Движения (виден при Таланте, экипированном ручном щите и Защитной Стойке) — Полудвижение за 0 ОД, раз в Ход (combat/movement-actions.mjs::declareBreach); 2 ОД, которые в Защитной Стойке стоит сама Атака, оплачивают и движение. НЕ покрыто: система не проверяет, что Атака в этом Ходу действительно будет, и порядок «до/после»; «щит в одной руке» понимается как любой экипированный ручной щит.",
    source: "Breacher / Прорыватель",
    reader: "module/combat/movement-actions.mjs (actorCanBreach, declareBreach, пункт «Прорыв»); module/rules/speed-talents.mjs (breacherReady)"
  },
  "speed.core.halfStep": {
    label: "В Ход, когда персонаж не совершает других движений, он может раз за свободное действие подвигаться на до ½ SPD,",
    source: "Half-Step / Полушаг", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Half-Step / Полушаг»): module/combat/movement-actions.mjs::declareHalfStep; module/combat/recoil-pool.mjs"
  },
  "speed.core.jumper": {
    label: "Реализовано (сверка главы 3): Прыжок стоит 1 ОД вместо 2; в диалоге «Прыжок» у носителя есть галочка «Как часть Натиска» (стоит сама, если Натиск уже объявлен) — тогда 0 ОД, Натиск уже оплачен (combat/movement-actions.mjs::_resolveJump, rules/speed-talents.mjs::jumpApCost). НЕ покрыто: галочка на честном слове — система не проверяет, что прыжок действительно внутри Натиска.",
    source: "Jumper / Прыгун",
    reader: "module/combat/movement-actions.mjs (showJumpDialog, _resolveJump); module/rules/speed-talents.mjs (jumpApCost)"
  },
  "speed.core.leapUp": {
    label: "Реализовано (сверка главы 3): с Талантом пункт «Встать» в меню Движения сразу снимает Состояние «Повален» за 0 ОД, без выбора способа (combat/movement-actions.mjs::declareStandUp/_standUpPlain, rules/speed-talents.mjs::standUpApCost). Запрет Вскочить после успешного Оглушения при сбивании с ног (Ещё Не Всё, condition.denyLeapUp.afterStunProne) читается: помеченному Вскочить не помогает, любое вставание +1 ОД (rules/takedown.mjs). НЕ покрыто: Шагоход встаёт по своей карточке (combat/walker.mjs), где «Вскочить — полудействие» лишь напоминание текстом.",
    source: "Leap Up / Вскочить",
    reader: "module/rules/speed-talents.mjs (standUpApCost); module/combat/movement-actions.mjs (declareStandUp, _standUpPlain)"
  },
  "speed.core.preternaturalSpeed": {
    label: "Реализовано (сверка главы 3): дальность Натиска на листе равна дальности Бега, SPD×6 (rules/character/movement.mjs, rules/speed-talents.mjs::speedTalentDistances); подсветка и карточка Натиска показывают её. Надёжная Поступь Сквата («не более 3×SPD пешком») сильнее — при ней дальность не меняется.",
    source: "Preternatural Speed / Запредельная Скорость",
    reader: "module/rules/character/movement.mjs; module/rules/speed-talents.mjs (speedTalentDistances)"
  },
  "speed.core.quickDraw": {
    label: "Реализовано (сверка главы 3): тумблер «Экипировано» у подходящего оружия (метательное, пистолет, «Ручное» = винтовка, рукопашное в одну руку) берёт его за 0 ОД вместо 1 (combat/quick-draw.mjs, sheets/tabs/gear.mjs::equipItem). Из неудобной Разгрузки или слота не действует (constants/rig.mjs::inAwkwardRigLocation; Забирай Всё это снимает); не размещённое в Разгрузке не штрафуется. Чеку гранаты на Разгрузке можно сорвать бесплатно один раз в Ход (combat/draw-action.mjs, флаг quickDrawPinThisTurn). НЕ покрыто: «инструмент в одной руке» — у инструментов в системе нет цены Взять; «винтовка» понимается как весь класс «Ручное» (допущение).",
    source: "Quick Draw / Быстрое Выхватывание",
    reader: "module/combat/quick-draw.mjs; module/sheets/tabs/gear.mjs (equipItem); module/constants/rig.mjs (inAwkwardRigLocation); module/combat/draw-action.mjs (чека гранаты)"
  },
  "speed.core.quickStore": {
    label: "Реализовано (сверка главы 3): снятие галочки «Экипировано» у подходящего оружия (тот же перечень, что у Быстрого Выхватывания) стоит 0 ОД вместо 1 (combat/quick-draw.mjs, sheets/tabs/gear.mjs::equipItem). Неудобная Разгрузка Складывание не ограничивает — книга оговорки не делает. НЕ покрыто: инструменты (у них в системе нет цены Сложить).",
    source: "Quick Store / Быстрое Складывание",
    reader: "module/combat/quick-draw.mjs; module/sheets/tabs/gear.mjs (equipItem)"
  },
  "speed.core.rapidReload": {
    label: "Реализовано (сверка главы 3, решение владельца 17.10.2026): ОД перезарядки делятся пополам вниз — «½» (1 ОД) → бесплатно, «1» (2 ОД) → 1 ОД, «2» (4 ОД) → 2 ОД (combat/reload.mjs, rules/speed-talents.mjs::rapidReloadApCost); на карточке перезарядки строка «Быстрая Перезарядка». Перезарядки без числа ОД («–», «†», «¼», N×M) и так бесплатны. НЕ покрыто: «пустой магазин выбрасывается под ноги» — в системе нет предметов на земле; скидка Fully Armed (−1 ОД) подключена в combat/reload.mjs, с Rapid Reload они не складываются — берётся лучшая (24.10.2026).",
    source: "Rapid Reload / Быстрая Перезарядка",
    reader: "module/combat/reload.mjs (_reloadWeapon); module/rules/speed-talents.mjs (rapidReloadApCost)"
  },
  "speed.core.reposition": {
    label: "Реализовано (сверка главы 3, решение владельца 17.10.2026): при начале боя в чат падает карточка с носителями Таланта в порядке Инициативы (combat/movement-actions.mjs::postRepositionCard, hooks.mjs combatStart); пункт «Смена Позиции» в меню Движения — Полудвижение за 0 ОД, один раз за бой, пока идёт первый Раунд (кольцо SPD×1 на карте). НЕ покрыто: токен двигает игрок сам; «сразу после бросков Инициативы, до первого Хода» не проверяется — пункт доступен весь первый Раунд.",
    source: "Reposition / Смена Позиции",
    reader: "module/combat/movement-actions.mjs (actorCanReposition, declareReposition, postRepositionCard); module/hooks.mjs (combatStart); module/rules/speed-talents.mjs (repositionAvailable)"
  },
  "speed.core.sprint": {
    label: "Реализовано (сверка главы 3, решение владельца 17.10.2026): Полное Движение на листе — SPD×3 (дистанция Натиска, по таблице главы 3); при объявлении Бега диалог «побежите дальше SPD×6?» — «да» даёт кольцо до SPD×12 (system.movement.sprintRun), сам run для прочих механик не удваивается. Дальний Бег два Раунда подряд в одном бою → +1 Усталости в конце второго Хода автоматически (combat/movement-actions.mjs::applySprintTurnEnd). Дальность теперь держит измеритель пути (wdbc-l2urs): ответ «нет» — токен не пустят дальше SPD×6, «да» — дальше SPD×12 (combat/path-limit.mjs). НЕ покрыто: Усталость по-прежнему идёт от ОТВЕТА игрока, а не от пройденного (ответил «да», но пробежал меньше SPD×6 — Усталость всё равно взведётся); у носителя Запредельной Скорости Полное Движение считается от обычного Натиска SPD×3, а не от SPD×6 (допущение); Надёжная Поступь Сквата отменяет Спринт.",
    source: "Sprint / Спринт",
    reader: "module/rules/character/movement.mjs (move, sprintRun); module/combat/movement-actions.mjs (declareRun, applySprintTurnEnd); module/hooks.mjs (updateCombat); module/rules/speed-talents.mjs (speedTalentDistances, sprintFatigueDue)"
  },
  "speed.core.technicalKnock": {
    label: "Реализовано (сверка главы 3): Расклин стоит 1 ОД (Полудействие) вместо 2 (combat/clear-jam.mjs::rollClearJam, rules/speed-talents.mjs::clearJamApCost); тест Tech-Use / Trade(Weaponsmith) остаётся прежним.",
    source: "Technical Knock / Технический Трюк",
    reader: "module/combat/clear-jam.mjs (rollClearJam); module/rules/speed-talents.mjs (clearJamApCost)"
  },
  // ── Миньоны
  // «Игнорирует требования по Inf для Миньонов-<группы>» — Черты Архетипов
  // (сверка 28.09.2026): Survivor — звери, Master of Machines — машины;
  // Serpent's Tongue (люди) и Демонолог (демоны) заводят .human/.daemon сами,
  // вместе с выдачей на своих Чертах (реестр требует достижимости ключа).
  "minion.ignoreInfamy.beast": {
    label: "Требование по Inf (Бесчестию) у Таланта Миньона группы «Зверь» не действует.",
    source: "Survivor / Выживальщик", reader: "module/apps/minion-talent.mjs (talentRequirements ignoreInfamy)"
  },
  "minion.ignoreInfamy.machine": {
    label: "Требование по Inf (Бесчестию) у Таланта Миньона группы «Машина» не действует.",
    source: "Master of Machines / Повелитель Машин", reader: "module/apps/minion-talent.mjs (talentRequirements ignoreInfamy)"
  },
  "minion.core.belovedLeader": {
    label: "Миньоны персонажа получают +10 Лояльности.",
    source: "Beloved Leader / Обожаемый Лидер",
    reader: "module/rules/minion-build.mjs::minionLoyalty"
  },
  "minion.core.betrayer": {
    label: "Раз в сессию персонаж может убить собственного Миньона, чтобы получить +20 (+10 если Миньон легко заменим) к следующему тесту Inf или восста…",
    source: "Betrayer / Предатель", reader: "module/apps/talent-rest.mjs::betrayMinion — кнопка на листе Таланта; +20/+10 к следующему тесту Inf — rules/situational.mjs (BETRAYER_FLAG)"
  },
  "minion.core.cannonFodder": {
    label: "Можно взять несколько раз для каждого Миньона. Миньон теряет 20 Лояльности, но если умирает,",
    source: "Cannon Fodder / Пушечное Мясо",
    reader: "module/rules/minion-build.mjs::cannonFodderPenalty → minionLoyalty (−20 выбранному Миньону, system.targetMinion); выбор — module/apps/cannon-fodder.mjs"
  },
  "minion.core.lordOfChaos": {
    label: "Персонаж увеличивает максимум своих Миньонов на 50% (окр.▼).",
    source: "Lord of Chaos / Лорд Хаоса",
    reader: "module/rules/minion-build.mjs::minionCapacity (⌊1,5 × максимум⌋) → шапка блока СОЦИУМ (sheets/tabs/minions-panel.mjs); максимум нигде не запрещает завести Миньона сверх — только показывается"
  },
  "minion.core.minionOfChaos": {
    label: "Уровень: разный. Можно брать несколько раз, каждый раз даёт персонажу одного Миньона. Цены, требования и создание — в подразделе «Миньоны».",
    source: "Minion of Chaos / Миньон Хаоса", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Minion of Chaos / Миньон Хаоса»): module/apps/minion-talent.mjs; module/rules/minion-build.mjs"
  },
  "minion.core.tyrant": {
    label: "Стартовая Лояльность Миньонов персонажа может использовать Inf.",
    source: "Tyrant / Тиран",
    reader: "module/rules/minion-build.mjs::minionLoyalty (большее из обычной характеристики и Inf)"
  },
  "minion.core.unholyDevotion": {
    label: "Получив попадание, любой Миньон персонажа в пределах Полудвижения может пройти А+0 и получить попадание вместо него (+30,",
    source: "Unholy Devotion / Нечестивая Преданность",
    reader: "module/combat/unholy-devotion.mjs (кандидаты в карточке атаки: module/combat/attack.mjs, attack-card.mjs; кнопка .wh-unholy-devotion-btn в module/hooks.mjs) + module/rules/unholy-devotion.mjs"
  },
  // ── Пилот
  "pilot.core.aceOperator": {
    label: "Персонаж может потратить Очко Бесчестия, чтобы уменьшить число Провалов на вождение техники на A.b, потенциально превращая Провал в Успех,",
    source: "Ace Operator / Ас Оператор", reader: "module/combat/ace-operator.mjs::aceOperatorButtonHtml/useAceOperator ← combat/vehicle.mjs (Вираж, Трудный Ландшафт, встречный Вираж против Тарана — обе стороны)"
  },
  "pilot.core.dive": {
    label: "Находясь на Высокой высоте, пилот может вместо Виража спуститься на Приземную высоту и избежать всех атак по нему,",
    source: "Dive / Нырок", reader: "ПРАВИЛО СТОЛА (решено за столом 29.11.2026, справка Аудита 04.12.2026): высот авиации система не ведёт."
  },
  "pilot.core.holdHarder": {
    label: "Раз в Раунд персонаж может добавить +20 к тесту Operate на маневры. При Провале машина получает Критический Эффект 1d5 в Шасси.",
    source: "Hold Harder! / Держитесь!", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Hold Harder! / Держитесь!»): на Вираже и Трудном Ландшафте машины, где персонаж водитель, перед броском спрашивается «Держитесь! +20» (раз в Раунд); провал сам бросает Критический Эффект 1d5 по Ходовой и пишет его на карточке. Дл…"
  },
  "pilot.core.hotshotPilot": {
    label: "Персонаж может водить технику ксеносов и совершенно незнакомые модели техники со штрафом −10 без всякого обучения.",
    source: "Hotshot Pilot / Искусный Пилот", reader: "ПРАВИЛО СТОЛА (решено за столом 29.11.2026, справка Аудита 04.12.2026): высот авиации и аварий система не ведёт."
  },
  "pilot.core.jink": {
    label: "Тратя Очко Бесчестия на переброс Виража или Уклонения шагохода, персонаж делает второй бросок без штрафов за Размер машины и отрицательную М…",
    source: "Jink / Манёвр Уклонения",
    reader: "module/rules/defence-reroll.mjs::jinkApplies — переброс за Очко из меню карточки Виража (combat/vehicle.mjs::_performSwerve) и Уклонения шагохода (combat/walker.mjs::performWalkerDodge) без штрафа за Размер; Очко платит пилот/водитель (hooks.mjs, rerollActorUuid карточки)"
  },
  "pilot.core.pedalToMetal": {
    label: "Водитель может увеличить SPD машины на свой P.b, но в этот Ход машина не может поворачивать и до начала следующего Хода водителя не может со…",
    source: "Pedal to Metal / Педаль в Пол", reader: "module/rules/pedal-to-metal.mjs — кнопка Таланта, +P.b к SPD машины, Вираж закрыт до следующего Хода водителя"
  },
  "pilot.core.pushTheLimit": {
    label: "Раз в Раунд персонаж может добавить +10 к тесту Operate на маневры. При Провале техника получает 1 непоглощаемого урона в Шасси за каждый Пр…",
    source: "Push the Limit / Преодолеть Предел", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Push the Limit / Преодолеть Предел»): на Вираже и Трудном Ландшафте машины, где персонаж водитель, перед броском спрашивается «Преодолеть Предел +10» (раз в Раунд); провал сам снимает со Структуры по 1 непоглощаемого урона в Ходовую за Пр…"
  },
  "pilot.core.putThatOut": {
    label: "За полное действие персонаж может потушить Пожар в машине, получив 1 Усталости и 1d10 E(Fl) Dmg, игнорирующего броню.",
    source: "Put That Out! / Гаси Это!", reader: "module/combat/put-that-out.mjs — кнопка Таланта: полное действие, 1 Усталость, 1d10 E(Fl) без брони"
  },
  "pilot.core.rollWithIt": {
    label: "Персонаж может Уклоняться от эффектов аварий, действующих на экипаж, как от обычных атак. Успешно уклонившись от взрыва боекомплекта,",
    source: "Roll With It / Выдержи", reader: "ПРАВИЛО СТОЛА (решено за столом 29.11.2026, справка Аудита 04.12.2026): аварий техники система не ведёт."
  },
  "pilot.core.screechingSteel": {
    label: "Персонаж может стрелять из орудий с поломкой «Орудие Заклинило», как если бы её не было,",
    source: "Screeching Steel / С Визгом Стали", reader: "ПРАВИЛО СТОЛА (решено за столом 29.11.2026, справка Аудита 04.12.2026): аварий техники система не ведёт."
  },
  "pilot.core.senseOfBalance": {
    label: "Когда Шагоход получает эффект Опрокидывание, пилот может пройти Operate(P)−10, чтобы отменить его и устоять на ногах.",
    source: "Sense of Balance / Чувство Баланса",
    reader: "module/combat/walker.mjs::trySenseOfBalance (в начале resolveTipOver, ДО урона) — тест пилота Operate (Surface) с Восприятием вместо Ловкости, −10; успех отменяет Опрокидывание. Уже Опрокинутая машина теста не получает"
  },
  "pilot.core.tankAce": {
    label: "Персонаж может использовать Таланты группы Стрелок на орудии, которым управляет лично, а как командир машины — передать до ½ I.b (окр.",
    source: "Tank Ace / Танковый Ас", reader: "module/rules/tank-ace.mjs::tankAceVehicleTalents → module/sheets/vehicle-sheet.mjs (выстрел орудием машины) → module/rules/gunner-talents.mjs::withVehicleGunnerTalents/hasGunnerTalent: свои Таланты Стрелка оператора с Танковым Асом и первые ½ I.b (окр.▲) Талантов Стрелка командира с Танковым Асом всему экипажу машины; выбор Талантов командиром не ведётся — по порядку списка. На орудии машины действуют только Таланты, что считаются внутри броска (rules/tank-ace.mjs::VEHICLE_FIRE_GUNNER_TALENTS: Меткий Выстрел, Прикладная Физика, Огонь на Подавление); остальным нужно окно атаки машины — РАЗОБРАТЬ"
  },
  "pilot.core.tankCommander": {
    label: "Когда персонаж занимает станцию командира машины, весь экипаж может действовать в Инициативу командира,",
    source: "Tank Commander / Танковый Командир", reader: "module/combat/ace-operator.mjs::useTankCommander — Инициатива экипажа; tankCommanderFreeCommand → module/sheets/squad-sheet.mjs — свободная Короткая Команда раз в Ход"
  },
  // ── Два оружия
  "dualWield.core.allGunsBlazing": {
    label: "Делая две атаки короткой/длинной очередью по одной цели, та проходит тест на Подавление+0. Если обе атаки длинной очередью — Подавление−20. Смоделировано (wdbc-pb60): режим огня второй руки — свой независимый выбор в окне «Обе руки» (по умолчанию Одиночный, первую руку не копирует), а модификатор и кнопка теста Подавления цели считаются сами, когда обе атаки пары реально очереди.",
    source: "All Guns Blazing / Огонь из Всех Орудий",
    reader: "module/rules/dual-wield-talents.mjs — allGunsBlazingMod; module/sheets/attack-dialog.mjs + attack/dialog.mjs — режим огня второй руки; module/combat/attack.mjs + attack-card.mjs — кнопка теста Подавления"
  },
  "dualWield.core.ambidextrous": {
    label: "Персонаж не получает штраф −20 за использование оружия в неосновной руке и уменьшает штраф за парное оружие на 10.",
    source: "Ambidextrous / Амбидекстр", reader: "module/rules/dual-wield.mjs — dualWieldMods (снимает штраф неосновной руки, −10 к парному)"
  },
  "dualWield.core.bladeDancer": {
    label: "Персонаж уменьшает штраф за парные мечи на 10.",
    source: "Blade Dancer / Танцор с Клинками", reader: "module/rules/dual-wield.mjs — dualWieldMods (−10 на паре мечей)"
  },
  "dualWield.core.brawler": {
    label: "Персонаж уменьшает штраф за парное оружие для атак кулаками на 10.",
    source: "Brawler / Боксёр", reader: "module/rules/dual-wield.mjs — dualWieldMods (−10 на паре кулаков)"
  },
  "dualWield.core.crossblock": {
    label: "Вооружённый двумя рукопашными оружиями с Балансом не ниже 0, персонаж суммирует бонусы на Парирование от свойств, Качества и модификаций обоих оружий, но, парируя обоими, не может использовать Counter Attack и Riposte. Смоделировано (wdbc-pb60). НЕ смоделирован «Размер на 1 больше обычного»: предела Размера при Парировании в системе нет вовсе, поэтому гасить нечего — карточка Парирования напоминает о ступени столу.",
    source: "Crossblock / Крестовой Блок",
    reader: "module/rules/dual-wield-talents.mjs — crossblockPair; module/combat/defense.mjs — parryProfile (сумма бонусов) и _performParry (прячет кнопку Контратаки)"
  },
  "dualWield.core.fanOfKnives": {
    label: "Персонаж уменьшает штраф за парное метательное оружие на 10.",
    source: "Fan of Knives / Веер Ножей", reader: "module/rules/dual-wield.mjs — dualWieldMods (−10 на паре метательного)"
  },
  "dualWield.core.gunGuard": {
    label: "Вооружённый рукопашным оружием с Балансом не ниже −1 и винтовкой, выстрелы из неё в рукопашной не дают цели бонуса на Избегание. Смоделировано (wdbc-pb60) — гасится и +30 Винтовки, и +10 Карабина.",
    source: "Gun Guard / Винтовочная Гарда",
    reader: "module/rules/dual-wield-talents.mjs — gunGuardCancelsDodgeBonus; module/combat/attack.mjs — meleeShotDodgeBonus"
  },
  "dualWield.core.gunslinger": {
    label: "Персонаж уменьшает штраф за парные пистолеты на 10.",
    source: "Gunslinger / Македонец", reader: "module/rules/dual-wield.mjs — dualWieldMods (−10 на паре пистолетов)"
  },
  "dualWield.core.independentTargeting": {
    label: "Цели стрельбы персонажа с двух оружий могут быть на расстоянии более 10м друг от друга.",
    source: "Independent Targeting / Независимое Прицеливание",
    reader: "module/rules/dual-wield.mjs — targetSpreadExceeded (снимает предел 10 м между целями пары; окно атаки убирает строку о разлёте)"
  },
  "dualWield.core.maineGauche": {
    label: "Вооружённый двумя оружиями, одно из которых нож, и не использовав этот нож для атаки в предыдущий Ход, персонаж может перебрасывать тесты на Парирование этим ножом. Смоделировано (wdbc-pb60): переброс с выбором лучшего происходит сам, а «чем бил в прошлый Ход» система помнит (module/rules/turn-flags.mjs — список attackedThisTurn переезжает в attackedPrevTurn на старте своего Хода).",
    source: "Maine-Gauche / Мэн-Гош",
    reader: "module/rules/dual-wield-talents.mjs — maineGaucheParryReroll; module/combat/defense.mjs — _performParry"
  },
  "dualWield.core.pounder": {
    label: "Вооружённый парой топоров, булав, молотов или их комбинацией: успешно Парировавший теряет все неиспользованные Успехи и парирует второе оружие отдельным тестом. Смоделировано частично (wdbc-pb60) — карточка попадания напоминает об этом защищающемуся; само обнуление не считается, «неиспользованных Успехов защиты» система не хранит.",
    source: "Pounder / Молотильщик",
    reader: "module/rules/dual-wield-talents.mjs — pounderPair; module/combat/attack.mjs + attack-card.mjs — примечание notes.pounder"
  },
  "dualWield.core.savage": {
    label: "Вооружённый парными когтями, персонаж может перебрасывать одну неудачную атаку ими в Ход и получает +2 Успеха при успешной атаке. Смоделировано: +2 к степени удачной атаки когтем из пары (wdbc-pb60); переброс одной неудачной атаки в Ход — пункт меню Очков карточки атаки.",
    source: "Savage / Дикарь",
    reader: "module/rules/dual-wield-talents.mjs — savageExtraHits (module/combat/attack.mjs — надбавка к deg), savageRerollOffered (module/hooks.mjs — переброс раз в Ход)"
  },
  "dualWield.core.sidearm": {
    label: "Персонаж уменьшает штраф за парное оружие на 10, если одно из них — пистолет, а второе — рукопашное.",
    source: "Sidearm / Запасной Ствол", reader: "module/rules/dual-wield.mjs — dualWieldMods (−10 на пистолет + рукопашное)"
  },
  "dualWield.core.sideblade": {
    label: "Персонаж уменьшает штраф за парное оружие на 10, если одно из них — нож.",
    source: "Sideblade / Запасной Клинок", reader: "module/rules/dual-wield.mjs — dualWieldMods (−10, если одно из двух — нож)"
  },
  "dualWield.core.twoWeaponWielder": {
    label: "Персонаж может совершать атаки с обеих рук как одну атаку, занимающую наибольшее действие из двух, но эти атаки получают −20.",
    source: "Two Weapon Wielder / Два Оружия", reader: "module/rules/dual-wield.mjs — canDualWield (галочка «Обе руки» в окне атаки); module/sheets/attack/dialog.mjs — одно действие на пару и второй бросок"
  },
  // ── Пси-стойкость
  "psyResist.core.aetherCocoon": {
    label: "За каждую действующую на него психосилу (Вливания, Изменения, Ауры, Призывы с зонами влияния) персонаж уменьшает штраф к W от Daemonic Prese…",
    source: "Aether Cocoon / Эфирный Кокон", reader: "Правило psyResist.aetherCocoon (module/rules/library/core.mjs): rollBonus psychicDirect, valueFrom.selfPsychicPowersActing ×2 — module/rules/resolve-test.mjs ← warp-effect-guard.mjs::psychicPowersActingOn. Область possession — тест против Атаки Одержимостью (apps/possession-attack.mjs); −2 за силу к штрафу Daemonic Presence — regions/auras.mjs::dreadReductionFor; +1 АР — combat/damage.mjs::aetherCocoonWarpAp. Демонические дары ведёт стол."
  },
  "psyResist.core.bastionOfIronWill": {
    label: "Персонаж получает +тPR×5 на любые встречные тесты против психосил.",
    source: "Bastion of Iron Will / Бастион Железной Воли",
    reader: "Запись Конструктора testMod (область psychicPower, +тPR×5, valueFrom selfCharBonus:pr) — module/rules/resolve-test.mjs::effectAppliesTo; тег ctx.soulBurn (module/hooks.mjs::_executeSoulBurn) исключает Выжигание Души."
  },
  "psyResist.core.defiance": {
    label: "Преимущество на встречные тесты против психосил (кроме непрямых), выжигания души, атак одержимостью и прочих Варп-эффектов, вызванных Ненавистными врагами. Смоделирована часть «тест Сопротивления психосиле»: переброс «лучший из двух» (опциональная радиокнопка в окне теста) предлагается, только если кастер — цель Таланта Hatred; Непрямые силы исключены. Раньше запись была kind:\"reroll\" с областью «любой тест» — шире книги (3-defiance). Выжигание Души (бросок без диалога): цель с Неповиновением против псайкера из Ненавистных бросает Волю дважды и берёт лучший сама (psychic-resist-reroll.mjs). Одержимость и «прочие Варп-эффекты» не смоделированы — Преимущество там ведёт стол.",
    source: "Defiance / Неповиновение",
    reader: "module/rules/hatred.mjs — hatredRules (правило hatred.defiance, область psychicThreat); module/hooks.mjs — genericTest (кастер → ctx.targetActor); module/rules/psychic-resist-reroll.mjs + module/hooks.mjs::_executeSoulBurn (Выжигание Души, авто-переброс); hatred.defiancePossession — Атака Одержимостью (apps/possession-attack.mjs)"
  },
  "psyResist.core.divineProtection": {
    label: "Раз в Раунд, получая эффект психосилы, демонического дара, варп-оружия, выжигания души или иной полагающийся на Варп эффект,",
    source: "Divine Protection / Божественная Защита", reader: "module/rules/warp-effect-guard.mjs (divineProtectionAvailable/attemptDivineProtection) — гейт Сопротивления психосиле и Выжигание Души (module/hooks.mjs). Не смоделировано: дары, варп-оружие, иные Варп-эффекты."
  },
  "psyResist.core.donTTrustYourEyes": {
    label: "Подвергаясь психосиле, изменяющей восприятие, ГМ тайно проходит за персонажа Awareness−10; при Успехе персонаж узнаёт,",
    source: "Don't Trust Your Eyes / Не Верь Глазам Своим", reader: "module/combat/warp-guard.mjs — runWarpOffer(\"perception\"): тайный бросок ГМ Awareness−10 (кнопка карточки сопротивления)."
  },
  "psyResist.core.forsaken": {
    label: "Связанные и несвязанные псайкеры получают −10 на тесты психосил, действующих только на этого персонажа,",
    source: "Forsaken / Отверженный", reader: "Правила psyResist.forsaken.resist (−10 к Сопротивлению силам демонов, авто) и psyResist.forsaken.cast (−10 к силе на Отверженного, галочка) — module/rules/library/core.mjs; предикаты targetIsDaemon/targetHasTalent; psyResist.forsaken.possession (−10 против Атаки Одержимостью)."
  },
  "psyResist.core.gazeIntoAbyss": {
    label: "Персонаж получает на 1 Порчи меньше от эффектов Феноменов, Прорывов, Варп-Шока, Отвращения Варпа, Психосил и Атаки Одержимостью.",
    source: "Gaze Into Abyss / Взгляд в Бездну",
    reader: "module/rules/defiance-talents.mjs::gazeIntoAbyssReduction; module/sheets/tabs/psychic.mjs — Порча Варп-Шока манифестации (−1 за каждое взятие); module/apps/possession-attack.mjs — Порча пережившего Одержимость."
  },
  "psyResist.core.infernalFamiliarity": {
    label: "Персонаж считает всех демонов имеющими Рейтинг Страха на 1 ниже настоящего и уменьшает штраф к W от Трейта Daemonic Presence на 5. Смоделировано: (1) в окне Теста Страха при галочке «Демон» рейтинг на 1 меньше, на 0 — тест не нужен (допущение по образцу Стального Сердца: книга про 0 молчит); (2) штраф Daemonic Dread, который выдаёт аура Daemonic Presence, для носителя на 5 меньше, при нуле не выдаётся. Не смоделировано: источник Страха-демон определяется галочкой «Демон» (или Чертой Daemonic у выделенной цели), а не самой системой.",
    source: "Infernal Familiarity / Инфернальное Знакомство",
    reader: "module/rules/fear-ignore.mjs::fearIgnore (infernal) ← module/combat/fear.mjs::_executeFearRoll и module/sheets/tabs/disorders.mjs::openFearDialog (предпросмотр Порога); штраф ауры — module/regions/auras.mjs::sweepAurasOnScene (dreadReductionFor) → module/rules/defiance-talents.mjs::reduceDaemonicDread"
  },
  "psyResist.core.neuralTriggers": {
    label: "Когда персонаж вынужден действовать против своей воли (контроль разума/тела/бионики, чуждые эмоции, паразитический контроль,",
    source: "Neural Triggers / Нейральные Триггеры", reader: "module/combat/warp-guard.mjs — postWarpOffers/runWarpOffer (кнопка карточки сопротивления; hooks.mjs, .psy-resist-request-btn и .wh-warp-offer-btn). Контроль тела/бионики и пр. ведёт стол."
  },
  "psyResist.core.orthoproxy": {
    label: "Персонаж получает +20 на тесты сопротивления контролю разума и допросу.",
    source: "Orthoproxy / Ортопрокси",
    reader: "Запись Конструктора testMod (область interrogation, +20) — module/rules/resolve-test.mjs::effectAppliesTo; module/apps/torture.mjs::resolveTorture ставит ctx.interrogation на встречный тест жертвы. Контроль разума — rules/library/core.mjs «psyResist.orthoproxy.mind» (галочка в тесте Воли против психосилы)."
  },
  "psyResist.core.psychicCollapse": {
    label: "За полудействие псайкер может развеять психосилу, что поддерживал на себе/оружии (поддержание которой уменьшает его тPR),",
    source: "Psychic Collapse / Психический Обвал", reader: "module/combat/warp-guard.mjs — runWarpOffer(\"collapse\") → psychicCollapse: полудействие, своя сила на себе/оружии и чужая на себе развеиваются, Феномен; против Атаки Одержимостью — offerCollapseAgainstPossession (apps/possession-attack.mjs)."
  },
  "psyResist.core.shieldOfContempt": {
    label: "Потратив 1 ОБ и 5 минут на ритуал, персонаж обязан каждый раз, когда на него нацелена психосила (полезная или вредная), пройти W+0.",
    source: "Shield of Contempt / Щит Презрения", reader: "module/combat/warp-guard.mjs::tryShieldOfContempt (гейт .psy-resist-request-btn в hooks.mjs); «Щит активен» — тумблер Таланта (manualOff, apps/effects.mjs::isItemActive): включение — ритуал за 1 ОБ (startContemptRitual), без сознания Щит гаснет."
  },
  "psyResist.core.solipsism": {
    label: "Персонаж может перебрасывать все встречные тесты против психосил (кроме непрямых), одержимости или выжигания души. Смоделировано (решение владельца 25.10.2026): переброс «лучший из двух» на Сопротивление психосиле (кроме непрямых; радиокнопка в окне) и автоматически на Выжигание Души; «проиграл социальное взаимодействие» ведёт игрок/ГМ ручным тумблером в строке Таланта. Одержимость — без окна теста, ведёт стол.",
    source: "Solipsism / Солипсизм",
    reader: "Запись Конструктора kind:\"reroll\" (области psychicDirect, possession) — module/rules/resolve-test.mjs::effectAppliesTo; ручной тумблер — module/apps/effects.mjs::isItemActive (флаг manualOff), module/sheets/actor-sheet.mjs (talentManualToggle); Выжигание Души — module/rules/psychic-resist-reroll.mjs::psychicResistReroll"
  },
  "psyResist.core.strongMinded": {
    label: "Персонаж может перебрасывать встречные тесты против психосил и прочих основанных на Варпе эффектов, влияющих на его разум. Смоделировано (решение владельца 25.10.2026, вариант Б): переброс «лучший из двух» на Сопротивление психосиле, где сопротивляются Волей — оно считается «влияющим на разум» (шире текста книги). Атака Одержимостью — тоже. Прочие Варп-эффекты без своего теста ведёт стол.",
    source: "Strong Minded / Непреклонный",
    reader: "Запись Конструктора kind:\"reroll\" (области psychicMind, possession) — module/rules/resolve-test.mjs::effectAppliesTo; Выжигание Души — module/rules/psychic-resist-reroll.mjs::psychicResistReroll"
  },
  "psyResist.core.witchfinder": {
    label: "Персонаж может перебрасывать неудачные тесты Awareness на засекание проявления психосил и тесты Forbidden Lore (Psykers) для распознания психосилы; при Успехе последнего узнаёт детали силы, как от Пси-Чутья. Смоделировано: переброс «лучший из двух» на Awareness и Forbidden Lore (Psykers) при галочке «Засекаю/распознаю психосилу» в окне броска (система не знает, зачем бросают навык, — это решает игрок). Не смоделировано: «узнаёт детали силы в полной мере» — выдача деталей за столом (теста «распознать чужую силу» в системе нет).",
    source: "Witchfinder / Ведьмоискатель",
    reader: "Запись Конструктора kind:\"reroll\" (область psychicDetect) — module/rules/resolve-test.mjs::effectAppliesTo; галочка в окне броска — module/sheets/actor-sheet.mjs::_showSkillRollDialog (#witchfinder-psychic) ← module/rules/defiance-talents.mjs::witchfinderTestKind"
  },
  // ── Техномистик
  "technomystic.core.apocryphaCoil": {
    label: "Персонаж может установить в себя ещё одну Катушку Потенции (добывается отдельно). Её заряды нельзя использовать напрямую, но за полудействие можно переносить ⚡ между основной Катушкой и Апокрифой без тестов; заряжать Апокрифу через Электу-Индукторы за полное действие. Таланты и Трейты, увеличивающие максимум основной Катушки, на Апокрифу не влияют. Смоделировано (решение владельца 26.10.2026): поле system.apocryphaEnergy {value,max}; максимум — ручная база + только имплант «Катушка Потенции» (без Мотивных Банков и бонусов Талантов, решение 27.10.2026); кнопки «⇄ Перенос» (1 ОД) и «⚡ Зарядить Апокрифу» на вкладке ТЕХ.",
    source: "Apocrypha Coil / Катушка Апокрифа",
    reader: "module/rules/character/final-pools.mjs::prepareFinalPools (system.apocryphaEnergy.max) + module/rules/technomystic-resources.mjs::planCoilTransfer + module/sheets/tabs/tech.mjs::apocryphaTransfer / apocryphaCharge (кнопки .coil-apoc-transfer-btn, .coil-apoc-charge-btn; templates/actor/parts/tab-tech.hbs)"
  },
  "technomystic.core.cloudCognition": {
    label: "Подключённый к Ноосфере, раз в Ход за свободное действие персонаж может пройти Tech-Use(I)+0, чтобы передать до 2 своей Когниции (⚙) любому согласному подключённому к Ноосфере существу в радиусе I×2 м; цель не может восстановить так более ½I.b (окр.▲) ⚙ в Раунд. Смоделировано (решение владельца 26.10.2026): кнопка «Облако ⚙» на вкладке ТЕХ, запись в цель через ГМ-релей, потолок — ½I.b ЦЕЛИ (решение 27.10.2026); счётчик Раунда — флаг cloudCognitionReceived на цели {бой, число}, гаснет с её Ходом и не переживает бой.",
    source: "Cloud Cognition / Облачная Когниция",
    reader: "module/sheets/tabs/tech.mjs::cloudCognition (кнопка .cognition-cloud-btn) + module/rules/technomystic-resources.mjs::planCloudCognition + module/combat/gm-relay.mjs (вид grantCognition)"
  },
  "technomystic.core.decompile": {
    label: "Засекая Ноосферным Сканированием неизвестное себе Техночудо, персонаж может потратить 1 Когницию, чтобы распознать его,",
    source: "Decompile / Декомпиляция",
    reader: "module/sheets/tabs/tech.mjs::rollTechScan — после успешного Сканирования запрос «распознать за 1 ⚙» (rules/technomystic-talents.mjs::hasDecompile)."
  },
  "technomystic.core.digitalHatred": {
    label: "Персонаж уменьшает цену активации (но не Процессов) своих негативно воздействующих Техночудес на 1 Когницию, если они действуют только на его Ненавистных врагов. «Негативно воздействующее» — поле Техночуда harmful (проставлено в паке по книге); «только на Ненавистных» — все цели Foundry-таргета подходят под цели Таланта Hatred; без целей скидки нет.",
    source: "Digital Hatred / Цифровая Ненависть",
    reader: "module/rules/digital-hatred.mjs::techActivationCost ← module/sheets/tabs/tech.mjs::activateTechMiracle (−1 к cognitionCost, не ниже 0; Процессы не трогаются)"
  },
  "technomystic.core.digitalRevelation": {
    label: "Персонаж уменьшает суммарную цену всех своих Процессов на 1 Когницию. Можно брать до 3 раз (2-й требует For.Lore (Mechanicum)+20,",
    source: "Digital Revelation / Цифровое Откровение",
    reader: "module/rules/technomystic-talents.mjs::processCostTotal, processDiscounts; module/sheets/tabs/tech.mjs::cognitionRest (кнопка «↻» сама списывает цену Процессов с Когниции один раз за Ход, метка PROCESS_PAID_FLAG)."
  },
  "technomystic.core.electrovigour": {
    label: "Преимущество на тест Компенсатора (roll×2 + keepBest, module/rules/electrovigour.mjs) — авто, кнопка активации без диалога.",
    source: "Electrovigour / Электрорвение", reader: "module/sheets/tabs/tech.mjs::activateTechMiracle"
  },
  "technomystic.core.glimpseOfOmniscience": {
    label: "Персонаж может потратить 1 Когницию, чтобы перебросить тест Ноосферного Сканирования.",
    source: "Glimpse of Omniscience / Проблеск Всеведенья",
    reader: "module/sheets/tabs/tech.mjs::rollTechScan — запрос «перебросить за 1 ⚙» после проваленного Сканирования (rules/technomystic-talents.mjs::hasGlimpseOfOmniscience)."
  },
  "technomystic.core.motiveEucharist": {
    label: "Подключаясь Электу-Индукторами к портам другого техножреца, раз в Ход за свободное действие персонаж может передать до 3 своей Энергии (⚡) любому согласному персонажу в базовом контакте, подпитывая его Катушки Потенции. Передаётся Энергия, а не Когниция (книга). Смоделировано (решение владельца 26.10.2026): кнопка «Причастие ⚡» на вкладке ТЕХ, запись в цель через ГМ-релей; сперва основная Катушка цели, излишек — в её Апокрифу.",
    source: "Motive Eucharist / Мотивное Причастие",
    reader: "module/sheets/tabs/tech.mjs::motiveEucharist (кнопка .coil-motive-btn) + module/rules/technomystic-resources.mjs::planMotiveEucharist + module/combat/gm-relay.mjs (вид grantEnergy)"
  },
  "technomystic.core.noosphericPiety": {
    label: "Персонаж уменьшает суммарную стоимость Процессов своих скомпилированных Славословий на 1 Когницию (только готовых к активации,",
    source: "Noospheric Piety / Ноосферная Набожность",
    reader: "module/rules/technomystic-talents.mjs::processCostTotal (только скомпилированные Славословия); module/sheets/tabs/tech.mjs::cognitionRest (кнопка «↻» сама списывает цену один раз за Ход)."
  },
  "technomystic.core.omnimnesis": {
    label: "Персонаж может потратить 1 Когницию, чтобы перебросить тест I на активацию Техночуда или любой встречный тест I против чужого техночуда.",
    source: "Omnimnesis / Омнимнезис",
    reader: "module/sheets/tabs/tech.mjs::activateTechMiracle — запрос «перебросить за 1 ⚙» после проваленной активации (rules/technomystic-talents.mjs::hasOmnimnesis); module/combat/nooscan-detect.mjs::performInfoParry — переброс своего встречного Tech-Use(I) Инфо Парирования за 1 ⚙."
  },
  "technomystic.core.overclock": {
    label: "Раз в Ход за свободное действие персонаж может потратить 1 Энергию (⚡), чтобы восстановить себе до I.b Когниции (⚙),",
    source: "Overclock / Разгон",
    reader: "module/sheets/tabs/tech.mjs::overclock + кнопка .cognition-overclock-btn (templates/actor/parts/tab-tech.hbs); rules/technomystic-talents.mjs::overclockMax, OVERCLOCK_FLAG (раз в Ход, rules/turn-flags.mjs)."
  },
  "technomystic.core.powerCache": {
    label: "Персонаж увеличивает максимальный заряд Катушки Потенции на ½I.b (окр.▲). Не действует на Катушку Апокрифу.",
    source: "Power Cache / Силовой Заряд",
    reader: "module/rules/character/final-pools.mjs::prepareFinalPools — +½I.b (окр.▲) к system.energy.maxTotal"
  },
  "technomystic.core.recompile": {
    label: "За ментальное полудействие персонаж может потратить 1 Когницию, чтобы заменить одно скомпилированное Славословие другим равного или меньшего…",
    source: "Recompile / Рекомпиляция",
    reader: "module/sheets/tabs/tech.mjs::offerFastCompile; rules/technomystic-talents.mjs::recompileSources."
  },
  "technomystic.core.virtualMemory": {
    label: "Подключённый к Ноосфере, персонаж увеличивает максимум Когниции на 2 (при отключении «лишняя» теряется).",
    source: "Virtual Memory / Виртуальная Память",
    reader: "module/rules/character/final-pools.mjs::prepareFinalPools — +2 к system.cognition.max за копию (до 3), только при system.noosphereConnected"
  },
  "technomystic.core.votiveMass": {
    label: "Персонаж может скомпилировать Славословие за полное ментальное действие вместо <Рейтинг>×5 минут, потратив <Рейтинг>×4 Когниции.",
    source: "Votive Mass / Вотивная Месса",
    reader: "module/sheets/tabs/tech.mjs::offerFastCompile; rules/technomystic-talents.mjs::votiveMassCost."
  },
  // ── Механикум
  "mechanicum.core.binaryDominion": {
    label: "Персонаж может использовать Tech-Use вместо Command в тестах командования сервиторами, роботами и Скитариями,",
    source: "Binary Dominion / Бинарное Владычество",
    reader: "module/rules/binary-dominion.mjs::binaryDominionCommandBonus — подмена Command на Tech-Use против сервитора/робота/Скитария (источник module/rules/command-substitution.mjs, берётся лучшая из подмен); binaryDominionRisk — Риск 3 (сервиторы, роботы) или не ниже 3 (Скитарии) в module/sheets/squad-sheet.mjs::_effectiveRisk. Цель берётся из отмеченного токена, как у Живой Легенды. Сервитор/робот — Миньон группы «Машина» либо актор с меткой-Чертой «Servitor»/«Robot» (trait.servitor, trait.robot)."
  },
  "mechanicum.core.binaryFlock": {
    label: "Персонаж может брать миньонов-людей с Латами Скитарии или Трейтом Mechanicum Implants как Миньонов-машин (в расчёте требований и максимума М…",
    source: "Binary Flock / Бинарная Паства",
    reader: "module/rules/binary-dominion.mjs::effectiveMinionGroup — человек в латах Скитария/с Mechanicum Implants считается «Машиной» в module/rules/minion-build.mjs (groupTally, slotUsage) и блоке СОЦИУМ (module/sheets/tabs/minions-panel.mjs); галочка «считать как машину» в генераторе Миньона (module/apps/minion-creator.mjs: buildCountGroup) — Лояльность и требования Таланта по Int/Tech-Use при человеческом профиле; выбор хранится флагом flockMachine на слуге (isFlockMachineChoice) и учитывается слотом, максимумом и кнопкой «🔄 Лояльность» на листе слуги."
  },
  "mechanicum.core.blessingOfSteel": {
    label: "Потратив 5 минут на ритуал, персонаж может благословить оружие или набор брони, увеличив их Качество на 1 до конца следующего боя.",
    source: "Blessing of Steel / Благословение Стали",
    reader: "module/combat/blessing-of-steel.mjs::startBlessingOfSteel — кнопка на листе Таланта (module/apps/talent-actions.mjs), Качество предмета +1 ступень; возврат — clearBlessingOfSteel в module/hooks.mjs (deleteCombat)."
  },
  "mechanicum.core.calculusLogi": {
    label: "Персонаж может перебрасывать тесты на Logic, способен невероятно быстро подсчитывать вещи в поле зрения и проводить сложные вычисления в уме…",
    source: "Calculus Logi / Калькулюс Логи",
    reader: "Конструктор МЕХАНИКА (packs-src/talents/Механикум/Calculus_Logi) — kind:\"reroll\", rerollScope «skill», skillKey «logic»"
  },
  "mechanicum.core.cyberMantleCalibration": {
    label: "Персонаж увеличивает максимум своих мехадендритов на 1. Можно брать до I.b раз.",
    source: "Cyber-Mantle Calibration / Калибровка Кибер-Мантии",
    reader: "module/rules/mechadendrites.mjs::mechadendritePorts — каждая копия Таланта +1 к максимуму портов Кибер-Мантии (T.b + копии); перебор предела I.b подсвечивается на вкладке ТЕЛО (sheet-helpers.mjs::mechPortsView) и в Хирургеоне (apps/surgeon.mjs), покупку не запрещает"
  },
  "mechanicum.core.cyberneticExcellence": {
    label: "Персонаж может установить дополнительную бионическую руку, получая Трейт Multiple Arms (+1). Можно брать до ½I.b+1 (окр.▼) раз.",
    source: "Cybernetic Excellence / Кибернетическое Превосходство",
    reader: "module/rules/cybernetic-excellence.mjs (isCyberneticExcellence/cyberneticExcellencePurchases — по имени, не capabilityKey; потолок ½I.b+1 — cyberneticExcellenceCap, только справка, покупки им не ограничиваются), module/apps/cybernetic-excellence.mjs (синхронизация Трейта Multiple Arms на акторе)"
  },
  "mechanicum.core.cyberneticRebirth": {
    label: "Персонаж получает Трейт Machine(2).",
    source: "Cybernetic Rebirth / Кибернетическое Перерождение",
    reader: "запись Конструктора kind:\"trait\" на самом Таланте (Machine, рейтинг 2; apps/mechanics.mjs::rescaleTraitByRating) — не возможность-флаг, ключ оставлен для реестра"
  },
  "mechanicum.core.cyberpreacher": {
    label: "Преимущество на тесты категории «Бионика и Мехадендриты» механизировано (wdbc-u0by, автоматически, без галочки). Уменьшение вдвое времени восстановления после операции — не механизировано: пост-операционное восстановление не часть резолва Крафта",
    source: "Cyberpreacher / Киберпроповедник",
    reader: "module/rules/craft-advantage.mjs (cyberpreacherApplies/effectiveDiceMode), module/apps/craft-workshop.mjs::_rollShift"
  },
  "mechanicum.core.fleshIsWeak": {
    label: "Персонаж увеличивает рейтинг Трейта Machine на 1. Можно брать до ½I.b (окр.▲) раз.",
    source: "Flesh is Weak / Плоть Слаба",
    reader: "module/apps/flesh-is-weak.mjs::syncFleshIsWeak — рейтинг и броня Трейта Machine по числу копий (хуки createItem/deleteItem в warhammer-dbc.mjs); module/rules/flesh-is-weak.mjs::planFleshIsWeak."
  },
  "mechanicum.core.fleshmetal": {
    label: "Несмотря на Трейт Machine, персонаж может лечиться как органическое существо, получать эффекты Биомантии, есть,",
    source: "Fleshmetal / Плотеметалл",
    reader: "module/rules/fleshmetal.mjs::fleshmetalMachineApCut — Sanctified снимает AP от Machine (module/combat/damage.mjs::applyDamageToActor); fleshmetalHaywireText — подсказка таблицы ЭМИ (module/combat/damage.mjs). Лечение, еда, Биомантия и лекарства Machine в системе не запрещает."
  },
  "mechanicum.core.infiniteOptimization": {
    label: "Персонаж может заменить любую свою бионику/кибернетику одноимённой другого Качества/Вариации за 1 минуту без теста.",
    source: "Infinite Optimization / Бесконечная Оптимизация", reader: "ПРАВИЛО СТОЛА (решено за столом 29.11.2026, справка Аудита 04.12.2026): решает ГМ."
  },
  "mechanicum.core.ironGarden": {
    label: "Если у персонажа несколько одноимённых мехадендритов, он может атаковать ими в рукопашной как одним оружием со свойством Multi-strike (X),",
    source: "Iron Garden / Железный Сад",
    reader: "module/rules/iron-garden.mjs::ironGardenRating — Multi-strike (X) в module/combat/attack.mjs::_executeAttackRoll; ironGardenQuality — наименьшее Качество группы для броска и урона (attack.mjs, attack-threshold.mjs, sheets/attack-dialog.mjs); ironGardenHandsDiscount/ironGardenSharesHand — группа надетых дендритов занимает одну руку (module/rules/hands.mjs); «1 Реакция» — группа бьёт одним броском, Реакция за атаку списывается один раз."
  },
  "mechanicum.core.masterEngineseer": {
    label: "Персонаж получает +10 к Tech-Use на Крафт и ремонт. Может потратить Очко Бесчестия, чтобы автоматически преуспеть в расширенном тесте Tech-U…",
    source: "Master Engineseer / Мастер-Технопровидец",
    reader: "module/rules/craft-advantage.mjs masterEngineseerBonus() — module/apps/craft-workshop.mjs _rollShift (+10 Tech-Use на Крафт: бонус действует, когда Tech-Use — ведущий Навык смены в режиме Крафт); module/rules/craft-advantage.mjs masterEngineseerAutoEligible() + module/apps/craft-workshop.mjs::_offerEngineseerAutoSuccess — автоуспех за Очко Бесчестия, I.b Успехов за смену без броска. Потеря эффекта при перерыве больше суток — engineseerAutoAt в _rollShift. Ремонт — проект Крафта с галочкой «Ремонт» (craft-advantage.mjs masterEngineseerNoParts/destroyedWeaponsOf/craftShiftTitle; готовый ремонт снимает «Уничтожено» через combat/weapon-repair.mjs); «без запчастей» — галочка проекта-ремонта, строка в карточке. Банк Успехов ремонта книга не называет — вписывает стол."
  },
  "mechanicum.core.mechadendriteUse": {
    label: "Персонаж получил обучение, посвящение и гипнонаставление по использованию конкретного типа мехадендритов.",
    source: "Mechadendrite Use / Использование Мехадендритов",
    reader: "module/rules/mechadendrites.mjs::mechadendriteTraining — специализация Weapon/Utility; атака мехадендритом без (Weapon) −20 (weapon-training.mjs::weaponTrainingPenalty mechadendrite:true — attack-dialog.mjs, attack-threshold.mjs); необученный тип дендрита подсвечен на вкладке ТЕЛО (sheet-helpers.mjs::mechPortsView); с (Weapon) окно атаки дендритом даёт режимы «сосредоточение» (Multiple Arms по числу дендритов, combat/attack-limit.mjs) и «за Реакцию» (rules/mechadendrites.mjs::dendriteAttackBlock, sheets/attack/dialog.mjs)"
  },
  "mechanicum.core.steelRatio": {
    label: "Персонаж увеличивает максимальное количество изучения Таланта Sound Constitution на I.b.",
    source: "Steel Ratio / Стальное Сечение",
    reader: "module/rules/resilience-talents.mjs::steelRatioCapBonus → soundConstitutionWoundsMods (потолок копий Крепкого Телосложения + I.b; видно в строке «с учётом Черт» блока РАНЫ). Запрета лишних копий при покупке система по-прежнему не делает — лишние просто не считаются"
  },
  "mechanicum.core.testudo": {
    label: "За смену работы (без теста) персонаж может модифицировать щит для установки на мехадендрите (Manipulator, Technical, Plasma Cutter,",
    source: "Testudo / Тестудо",
    reader: "module/rules/testudo.mjs — кнопка «На мехадендрит» у щита на вкладке БОЙ (sheets/tabs/gear.mjs::toggleDendriteShield, предел ½WS.b▲); такой щит руку не занимает (rules/hands.mjs::weaponHandsRequired), не парирует (combat/equipped-melee.mjs) и не атакует (sheets/attack/dialog.mjs), AP даёт как обычно. Смена сектора при Смене Стойки — не моделируется (щиты без секторов)"
  },
  // ── Пугилист
  "pugilist.core.chokehold": {
    label: "Сжать персонажа наносит цели 1 Усталости, Заломить — 1 Усталости за Успех победы (или 1 даже при проигрыше).",
    source: "Chokehold / Удушение",
    reader: "module/combat/grapple.mjs::_doSqueeze (Сжать: +1 Усталость), _chokeholdWrenchHooks (Заломить: Усталость по Успехам победы, 1 при проигрыше — через onFail в module/combat/opposed-contest.mjs::runContestOutcome), resolveGrappleSuccess (победа в Захвате на 5+: по 1 за каждые полные 5); module/combat/grapple-talents.mjs::applyChokehold. «Успехи победы» = разница степеней встречного теста; «живые, нуждающиеся в кислороде» не определяются — напоминание в карточке; читается по имени Таланта и по этому ключу"
  },
  "pugilist.core.flyingKick": {
    label: "В Раунд, когда персонаж совершает Натиск в полёте или дерётся в воздухе с летающим противником,",
    source: "Flying Kick / Пинок с Полёта",
    reader: "module/rules/pugilist-talents.mjs::flyingKickHandsBonus → flyingKickAttackBonus → module/combat/attack-limit.mjs::attackActionLimit (+1 Атака в Ход за пару ног): только при высоте low/high и Базе «Натиск»; ног 2, у Четвероногого 4; читается по имени Таланта и по этому ключу. В бюджет рук для экипировки (rules/hands.mjs::maxHands) ноги НЕ входят — бюджет влияет только на атаки. Приближение: вторая атака стоит своё ОД (книга — часть одного действия)"
  },
  "pugilist.core.goadingStrike": {
    label: "Совершая атаку кулаком, персонаж может дать ей −20, чтобы при Успехе (даже при Избегании) сразу провести против цели Давление за свободное д…",
    source: "Goading Strike / Направляющий Удар",
    reader: "module/rules/pugilist-talents.mjs::goadingStrikeApplies/goadingStrikePenalty — галочка «Направляющий Удар» у кулака (sheets/attack/talent-toggles.mjs), штраф −20 строкой порога окна (sheets/attack-dialog.mjs), при Успехе по броску (до Избегания) кнопка свободного Давления на карточке атаки (combat/attack.mjs → combat/pugilist-strikes.mjs::startGoadingPress, hooks.mjs .wh-goading-btn; Давление — MELEE_CONTESTS.press, эффект победы feint-press.mjs::resolvePressSuccess; раз на карточку). «Кулак» = рукопашное категории «Кулаки» без щупалец. Читается по имени Таланта и по этому ключу"
  },
  "pugilist.core.haymaker": {
    label: "При атаке кулаком (до броска) персонаж может отказаться от атаки второй рукой в этот Ход, чтобы дать атаке +½ T.b Dmg;",
    source: "Haymaker / Тяжёлый Хук",
    reader: "module/rules/pugilist-talents.mjs::haymakerApplies/haymakerDamageBonus — галочка «Тяжёлый Хук» у кулака (sheets/attack/talent-toggles.mjs), +½T.b (окр.▼) к Dmg (combat/attack.mjs), отказ от второй руки = «Обе руки» окна не выбираются вместе с Хуком и закрыты до следующего Хода (метка haymakerHandForfeit, sheets/attack/dialog.mjs::haymakerBlocksSecondHand); после применения урона по цели (combat/damage.mjs) кнопка встречного теста S+0 vs S+0 (combat/pugilist-strikes.mjs, hooks.mjs .wh-haymaker-btn, раз на атаку), проигравшая цель — Ничком (statusApplyFields, Стена учтена). Читается по имени Таланта и по этому ключу"
  },
  "pugilist.core.headcracker": {
    label: "При безоружном ударе головой (не рогами) персонаж уменьшает штраф на Избирательные атаки в голову на 20 и не считает их ментальными,",
    source: "Headcracker / Головолом",
    reader: "module/sheets/attack-dialog.mjs (aimTargets: headcrackerHeadReduction, headCalledShotPenalty — rules/pugilist-talents.mjs): штраф Избирательной атаки в голову −20 → 0 для удара головой (не рогами); скидка складывается с Локусом Подношения, выше 0 не поднимается. НЕ автоматизировано: «не считать Избирательные атаки в голову ментальными», Concussive (0) при попадании в голову, возврат Реакции на 5+ Успехов; читается по имени Таланта и по этому ключу"
  },
  "pugilist.core.jockey": {
    label: "Персонаж может совершать Захват против целей крупнее себя через Acrobatics(A) вместо Athletics(S), игнорируя штрафы за разницу Размеров,",
    source: "Jockey / Жокей",
    reader: "module/combat/grapple.mjs::applyGrappleOnHit (Захват против крупнее через Acrobatics(A) без штрафа Размера, потолок +2 Размера; grappleTechDef, jockey:true) → module/combat/jockey.mjs::resolveJockeySuccess (метка «взобрался», карточка-подсказки, «Спешиться»); sheets/attack/mods.mjs — +10 на атаки по оседланной цели (jockeyMountedBonus). Оседланная цель не может атаковать Жокея (sheets/attack/dialog.mjs, jockeyAttackBlockReason). Управление Полудвижением цели — вручную; читается по имени Таланта и по этому ключу"
  },
  "pugilist.core.kneeStrike": {
    label: "Успешно взяв цель в Захват 2+ руками, персонаж может немедленно нанести автоматическое попадание ногой, которой ещё не атаковал,",
    source: "Knee Strike / Удар с Колена",
    reader: "module/combat/grapple.mjs::resolveGrappleSuccess (карточка с кнопками «в торс» и, при победе в Захвате на 5+ Успехов, «в голову»; module/combat/pugilist-strikes.mjs::startKneeStrike проверяет при нажатии: 2+ руки в Борьбе, свободная нога — счётчик ударов ногой за Ход legAttacksThisTurn из combat/attack.mjs, профиль «Kick / Пинок») → окно атаки пинком Стандартной Базой и Приёмом, бесплатно (rules/melee-talents.mjs::freeMeleeFlags), попадание автоматическое (1 Успех, sheets/attack/dialog.mjs), место — Торс или Голова, в голову — свойство Concussive (0) (combat/attack.mjs). Приближения: Захват в системе начинается одной рукой, число рук растёт в окне Борьбы — «2+ рукой» проверяется при нажатии, не при взятии; число ног 2 (4 у Quadruped). Читается по имени Таланта и по этому ключу"
  },
  "pugilist.core.pinDown": {
    label: "Держа врага в Борьбе 2+ руками, раз в Ход за свободное действие персонаж может провести Сжать,",
    source: "Pin Down / Прижать",
    reader: "module/combat/grapple.mjs::_doPinDown (кнопка «Прижать» в окне Борьбы: свободное Сжать раз в Ход при 2+ руках, метка на прижимающем); module/rules/situational.mjs (штраф цели на физические действия); module/sheets/attack/mods.mjs (атаки по прижимающему без +20); module/rules/turn-flags.mjs (метка снимается в начале Хода прижимающего). «Его следующего Хода» прочитано как Ход прижимающего; читается по имени Таланта и по этому ключу"
  },
  "pugilist.core.pounce": {
    label: "Успешно проведя Захват с базой Натиск и победив во встречном Athletics на 3+ Успеха, персонаж может немедленно за свободное действие провест…",
    source: "Pounce / Наскок",
    reader: "module/combat/grapple.mjs::resolveGrappleSuccess (Захват с Базы «Натиск», победа на 3+ Успеха → карточка с кнопкой) → module/hooks.mjs (.wh-pounce-btn) → pounceAction: свободный Повалить (общее состязание knockdown, Размер как у обычного), при 5+ Успехов — вторая часть (2+ руки, Ничком у наскочившего, свободное Сжать, свободный Заломить). «Успехи» = разница степеней встречного теста; читается по имени Таланта и по этому ключу"
  },
  "pugilist.core.rollingWithPunches": {
    label: "Персонаж увеличивает поглощение против безоружных атак на +½A.b, если не Оглушён, Беспомощен и атака не Незримая.",
    source: "Rolling With Punches / Скользить за Ударами",
    reader: "module/combat/damage.mjs::applyDamageToActor (rollingWithPunchesBonus, rules/pugilist-talents.mjs): +½A.b (вверх) к Поглощению против рукопашной безоружной атаки (интегральное оружие нападающего по weaponUuid), если не Оглушён/Беспомощен и атака не Незримая (data-unseen кнопки урона); двойной тест Concussive в голову — второй тест через A в hooks.mjs::_applyWeaponPropEffect (rollingWithPunchesDoubleTest, data-wp-unarmed/data-wp-unseen); читается по имени Таланта и по этому ключу"
  },
  "pugilist.core.roundhouseKick": {
    label: "Попадая по цели равного/меньшего Размера ударом ногой с Натиска (или если её Парируют, но не Уклоняются),",
    source: "Roundhouse Kick / Пинок с Разворота",
    reader: "module/combat/roundhouse.mjs::roundhouseButtonHtml ← module/combat/attack.mjs (кнопка на карточке попавшего Пинка с Натиска по цели не крупнее) → module/hooks.mjs (.wh-roundhouse-btn) → startRoundhouse: общее состязание Athletics(S)+10 vs Athletics(S)+0 (techniques.mjs::_showContestDialog), resolveRoundhouseSuccess — дальность ½ м за Успех до ½S.b м, дальше ¼A.b — Ничком; токен цели отлетает сам (gm-relay roundhousePush, ½S.b м сверяет ГМ); читается по имени Таланта и по этому ключу"
  },
  "pugilist.core.slam": {
    label: "Взяв цель в Захват и победив во встречном Athletics на 5+ Успехов при достаточном весе подъёма,",
    source: "Slam / Швырнуть",
    reader: "module/combat/grapple.mjs::resolveGrappleSuccess (победа в Захвате на 5+ Успехов → карточка с кнопками) → module/hooks.mjs (.wh-slam-btn) → slamAction → _doThrow/_doSwing с free:true (без ОД и без счётчика Атак; вес подъёма и Опору проверяют сами). «Успехи победы» = разница степеней встречного теста; читается по имени Таланта и по этому ключу"
  },
  "pugilist.core.thunderCharge": {
    label: "Проводя Напролом, противники, проигравшие во встречном тесте, всегда сбиваются с ног и получают урон, как если бы проиграли на 5+ Провалов.",
    source: "Thunder Charge / Громовой Натиск",
    reader: "module/combat/bulldoze.mjs::resolveBulldozeSuccess — при любой победе в Напроломе цель получает Ничком (с учётом Стены) и напоминание про урон Пинка как при 5+ Успехах (hasPugilistTalent, rules/pugilist-talents.mjs; читается по имени Таланта и по этому ключу). Урон Пинка не автоматизирован (стр. 40)."
  },
  "pugilist.core.unarmedMaster": {
    label: "Безоружные атаки персонажа теряют Primitive, он считается вооружённым при парировании голыми руками, его Захват нельзя Парировать,",
    source: "Unarmed Master / Безоружный Мастер",
    reader: "module/combat/attack.mjs (unarmedLosesPrimitive — безоружная атака без Primitive; grappleUnparryable — Парирование Захвата −999); module/combat/defense.mjs::_performParry (кулаки без −20, «вооружён против безоружной» +20 и Ответный удар); fistBalanceBonus (rules/pugilist-talents.mjs) в defense.mjs::parryProfile, sheets/attack-dialog.mjs и sheets/sheet-helpers.mjs — +1 Баланс кулаков (категория «Кулаки») ниже 0; читается по имени Таланта и по этому ключу"
  },
  "pugilist.core.whack": {
    label: "Персонаж может совершать безоружные атаки руками, в которых держит одноручное рукопашное оружие (кроме П+Л). Противники,",
    source: "Whack / Затрещина",
    reader: "module/combat/whack.mjs::whackStrike ← module/combat/attack.mjs: безоружный удар кулаком при занятых руках с одноручным рукопашным — первый раз по не видевшему −30 на Уклонение и Парирование цели; память «видел» (recordWhackSeen — токен Затрещинщика в поле зрения, rules/vision-target.mjs) сбрасывается в deleteCombat (hooks.mjs → clearWhackMemory); читается по имени Таланта и по этому ключу"
  },
  "pugilist.core.wrestler": {
    label: "Раз в Ход персонаж может перебросить любой тест на Борьбу, проведение Захвата или Уклонение от вражеского Захвата. Противники,",
    source: "Wrestler / Борец",
    reader: "module/rules/pugilist-talents.mjs::wrestlerDodgeReroll → module/combat/attack.mjs (forcedDefenceReroll на карточке Захвата: data-force-reroll=\"rerollSuccess\") → module/combat/defense.mjs::_performDodge (успешное Уклонение цели перебрасывается, остаётся второй бросок; Парирование не затронуто). Своя половина Таланта (раз в Ход перебросить тест Борьбы/Захвата/Уклонения от Захвата) не автоматизирована; читается по имени Таланта и по этому ключу"
  },
  // ── Берсерк
  "berserker.core.battleRage": {
    label: "В Ярости персонаж может совершать Парирование. Кроме того, когда Ярость движет его в почти верную гибель,",
    source: "Battle Rage / Боевой Гнев",
    reader: "module/rules/rage-behavior.mjs::rageAvoidanceVerdict (Парирование в Ярости открыто только с этим Талантом: combat/full-attack-lock.mjs::avoidanceVerdict → _performParry, верхом; combat/rage-behavior.mjs::rageAvoidanceRefusal → Парирование психосилы и Шагохода) и ::rageExitParts (+30 на тест выхода из Ярости — галочка «с позволения ГМа» в окне теста, combat/rage-behavior.mjs::attemptRageExit); читается по ИМЕНИ Таланта ИЛИ по этому ключу. «Заведомо превосходящий противник» — решает ГМ галочкой, не автоматически"
  },
  "berserker.core.berserkCharge": {
    label: "Персонаж получает ещё +10 на рукопашные приёмы при Натиске.",
    source: "Berserk Charge / Натиск Берсерка", reader: "module/rules/berserker-talents.mjs::meleeBaseBonus — +10 к рукопашному приёму на Базе «Натиск» (итого +30): окно атаки (sheets/attack/selection.mjs, по Базе, выбранной в окне), приём без оружия (sheets/attack-dialog.mjs), «Замахнуться» (combat/improvised-item.mjs, combat/grapple.mjs), колонка «Порог» на листе (sheets/sheet-helpers.mjs)"
  },
  "berserker.core.coldFury": {
    label: "Персонаж может свободно говорить и совершать ментальные действия в Ярости и не получает штрафа к F от Ярости;",
    source: "Cold Fury / Холодная Ярость; Aggression Module / Модуль Агрессии, Good.Q и Best.Q", reader: "module/rules/rage.mjs::rageRules — в Ярости нет штрафа −20 к F, псайкеру −10 на психотесты; rules/predicates.mjs::isMentalActionBlocked — Ярость не блокирует Ментальные действия и манифестацию; читается по ИМЕНИ Таланта ИЛИ по записи Конструктора (hasColdFury). Модуль Агрессии Good/Best выдаёт настоящий Талант (живая выдача по установке и Качеству — apps/mechanics.mjs::syncLiveGrants), hasColdFury видит его по имени. Свободная речь: социальные тесты в Ярости не проваливаются сами (combat/rage-behavior.mjs::rageSocialRefusal ← sheets/actor-sheet.mjs::_runTest); Ментальные траты ОД и Реакций открыты (combat/action-economy.mjs::actionBlockReason); психосилы манифестируются с −10 на психотесты и поддерживаются без теста W+0 в начале Хода (решение владельца 27.10.2026: тест Frenzy на сохранение поддержания этому Таланту не нужен, цена — только −10 психотестов); переброс неудачной попытки выйти из Ярости — кнопка на карточке, раз на карточку (combat/rage-behavior.mjs::rerollRageExit, card-once rageExitRerolled). НЕ смоделировано: переброс сопротивления нападению на союзника (в системе нет такого теста)"
  },
  "berserker.core.fireInBlood": {
    label: "Персонаж может войти в Ярость за полудействие.",
    source: "Fire in Blood / Огонь в Крови", reader: "module/combat/frenzy.mjs::frenzyEntryApCost/tryEnterRage ← module/sheets/tabs/combat.mjs (тумблер «Ярость»): вход в Ярость у владельца Frenzy в бою стоит 2 ОД (полное действие), с этим Талантом — 1 ОД (полудействие), с Гвоздями Мясника — 0; не хватает ОД — вход закрыт. Вне боя бесплатно. Ярость от других источников (Кхорнгор, наркотики, Икона Богохульства) ОД не берёт; читается по ИМЕНИ Таланта ИЛИ по этому ключу"
  },
  "berserker.core.focusedWrath": {
    label: "Используя Очко Бесчестия для рукопашной атаки по Ненавистной цели, персонаж усиливает эффект: Усиление +20 вместо +10; Переброс также даёт Преимущество; Успех — ещё +1 Успех; Атака Ненависти — Inf.b Успехов вместо 1 (мин.1). Смоделировано: Усиление и Переброс — в меню карточки атаки, Атака Ненависти — в окне атаки; Успех — пункт «Успех» меню карточки теста дописывает Успех в карточку (решение 27.10.2026), с Талантом +1 ещё.",
    source: "Focused Wrath / Сфокусированный Гнев",
    reader: "module/rules/focused-wrath.mjs (focusedWrathApplies: рукопашная + цель из Hatred) ← module/combat/focused-wrath.mjs::focusedWrathOnAttack ← module/hooks.mjs (doBonus: +20; doReroll: opts.reroll keepBest); module/sheets/attack/dialog.mjs (hateAttackDegrees: Inf.b Успехов); module/apps/infamy-success.mjs (Успех: +1 Успех и ещё +1); module/apps/infamy-points.mjs (focusedWrathBarNote — памятки Усиления/Переброса с полосы)"
  },
  "berserker.core.frenzy": {
    label: "За полное действие персонаж входит в боевую ярость: +10 к WS, S и W; −20 на все тесты BS, I и F; игнорирует −10 от Усталости;",
    source: "Frenzy / Ярость", reader: "module/rules/rage.mjs — РЕАЛЬНО по состоянию system.inRage (не по Таланту): +10 WS/S/W в характеристиках (rules/character.mjs), −20 на тесты BS/I/F (источник правил «rage»; стрельба — строка sheets/attack/mods.mjs), игнор Усталости (rules/situational.mjs), нельзя Оглушить (rules/condition-guards.mjs), автоуспех Морали (rules/morale-test.mjs, combat/fear.mjs, combat/intimidate.mjs, combat/field-execution.mjs); module/combat/frenzy.mjs — общий для любого актора лимит повторного входа за бой (wdbc-sk8s, wdbc-sh3qt: метка выхода в hooks.mjs updateActor, гейт входа — preUpdateActor в warhammer-dbc.mjs, исключения — наркотики и психосилы через options.whRageSource) и цена входа в ОД у владельца Frenzy (полное действие; Огонь в Крови — полудействие; Гвозди Мясника — свободно). Ментальные действия и манифестация заблокированы (rules/predicates.mjs::isMentalActionBlocked, wdbc-x1nz.2.32). Поведение (rules/rage-behavior.mjs, combat/rage-behavior.mjs, Sahara focused-wrath-20-bs п.2): Избегания закрыты без траты Реакции, Парирование — только с Боевым Гневом (combat/full-attack-lock.mjs::avoidanceVerdict, defense.mjs, mount.mjs, vehicle.mjs, walker.mjs); социальные тесты кроме Запугивания проваливаются сами (sheets/actor-sheet.mjs::_runTest); траты ОД/Реакций, помеченные physical:false (Ментальные), отказывают (combat/action-economy.mjs::actionBlockReason); в начале Хода — тест W+0 на сохранение поддержания психосил (провал снимает все через dispelAllSustained; у Холодной Ярости теста нет) и напоминание в чат «двигаться к ближайшему видимому противнику» с именем и дистанцией по токенам сцены (hooks.mjs::updateCombat → processRageTurnStart); кнопка «Выйти из Ярости» (лист/вкладка «Бой», HUD): тест W+0 (W с +10 самой Ярости) + 10 за каждый Ход после боя (считается от конца боя по игровому времени, 6 с = Ход; бонус теряется галочкой «союзники/пленники напали») + 30 Боевого Гнева, одна попытка в Ход (метка rageExitTried), успех снимает Ярость и закрывает повторный вход (combat/frenzy.mjs), провал — «обязан атаковать других» (метка rageExitFailed, напоминание меняется). НЕ делается: принуждение токена двигаться/атаковать (только напоминание), приоритет «сдавшиеся/обезоруженные» (по токенам различаются лишь беспомощные), потеря сознания при провале выхода"
  },
  "berserker.core.furiousAssault": {
    label: "После успешной атаки с базой Полная Атака (даже отменённой Избеганием) персонаж может потратить Реакцию,",
    source: "Furious Assault / Яростный Штурм",
    reader: "module/rules/berserker-talents.mjs::furiousAssaultOffered — module/combat/attack.mjs + attack-card.mjs (кнопка на успешной Полной Атаке), module/combat/furious-assault.mjs, module/hooks.mjs (.wh-furious-assault-btn: окно атаки с forceBase fullatk и тем же Приёмом; Реакция и отметка карточки — по броску, payOnRoll в sheets/attack/dialog.mjs)"
  },
  "berserker.core.hammerBlow": {
    label: "Атакой с базой Полная Атака персонаж добавляет +½WS.b (окр.▲) Pen и свойство Concussive (2) своему рукопашному оружию.",
    source: "Hammer Blow / Удар Молота",
    reader: "module/rules/berserker-talents.mjs::hammerBlowEffect — module/combat/attack.mjs (+½WS.b к Pen и Concussive (2) по Базе ЭТОЙ атаки, opts.baseKey; строка 🔨 в карточке). Захват, Быстрый Выхват, ответ на Парирование и Орды не видят"
  },
  "berserker.core.hatred": {
    label: "Цели, против которых у персонажа есть этот Талант (Ненавистные), дают ему +10 на рукопашные атаки по ним;",
    source: "Hatred / Ненависть",
    reader: "module/rules/hatred.mjs::hatredRules (reader: читает по ИМЕНИ Таланта hatredTargetsOf(), не по этому capabilityKey) — +10 на рукопашную атаку по Ненавистной цели, переброс встречного социального теста и теста Морали против неё. W+0 «пройти, чтобы отступить/сменить цель» не читается (поведенческое ограничение, не бонус)."
  },
  "berserker.core.killingStrike": {
    label: "Атакой с базой Полная Атака персонаж может потратить Очко Бесчестия, чтобы любые тесты на Избегание от неё авто-проваливались.",
    source: "Killing Strike / Смертельный Удар",
    reader: "module/rules/berserker-talents.mjs::killingStrikeApplies — module/combat/attack.mjs (Очко при попадании, dodgeMod/parryMod −999, метка killingStrikeThisTurn — rules/turn-flags.mjs), module/sheets/attack/talent-toggles.mjs (галочка в окне рукопашной)"
  },
  "berserker.core.mentalRage": {
    label: "Когда персонаж в Ярости, любой псайкер или демон, решивший воздействовать на его разум, получает Ступор на 1 Раунд,",
    source: "Mental Rage / Ментальный Гнев", reader: "module/rules/mental-rage.mjs::mentalRageTargets ← module/combat/mental-rage.mjs::applyMentalRage ← module/sheets/tabs/psychic.mjs::executePsychotest (манифестация силы с system.mindEffect по цели в Ярости с Талантом: Ступор кастеру на 1 Раунд, строка «эффект игнорируется» на карточке; срабатывает и при провале психотеста, на переброс повторно не накладывается). Признак mindEffect выставлен у 62 сил (Телепатия, Пустотный Мечтатель, Слаанеш и др.) по книжному тексту. Эффекты силы на цель система сама не накладывает; читается по ИМЕНИ Таланта ИЛИ по этому ключу"
  },
  "berserker.core.oneWillGoDown": {
    label: "Атакой с базой Полная Атака по Ненавистной цели персонаж может удвоить её Dmg (до Поглощения).",
    source: "One Will Go Down / Один Из Нас Падёт",
    reader: "module/rules/berserker-talents.mjs::oneWillGoDownApplies — module/combat/attack.mjs (Полная Атака по Ненавистной цели: Dmg ×2 до Поглощения — одно удвоение вместе с Беспомощной; 1d5 непоглощаемого урона носителю в руку при любом исходе, раз на атаку — переброс не платит; рука = потеря Ран носителя), module/sheets/attack/talent-toggles.mjs (галочка окна), module/combat/damage.mjs + module/combat/one-will-go-down.mjs (цель выведена из строя после применения урона → 1 Усталости сама; иначе кнопка «Подвести итог» на карточке атаки, hooks.mjs .wh-owgd-btn → T.b+W.b Усталости, потеря сознания — порог Усталости); читается по имени Таланта и по этому ключу"
  },
  "berserker.core.overpower": {
    label: "Атакой с базой Полная Атака персонаж может пройти S+0 vs S+0 после успешного парирования этой атаки врагом,",
    source: "Overpower / Пересилить",
    reader: "module/rules/berserker-talents.mjs::overpowerOffered — module/combat/defense.mjs (кнопка в карточке успешного Парирования; attackBaseKey с карточки атаки), module/combat/overpower.mjs (встречный тест S+0 vs S+0), module/hooks.mjs (.wh-overpower-btn). Урон после победы применяется вручную кнопкой карточки атаки"
  },
  "berserker.core.recklessCharge": {
    label: "Проводя Натиск, персонаж может скомбинировать его с Полной Атакой, получив все бонусы и штрафы последней вместо бонусов Натиска.",
    source: "Reckless Charge / Безрассудный Натиск", reader: "module/constants/combat.mjs::MELEE_BASES.recklessCharge (составная База: приём +30 вместо +20) — module/rules/melee-base.mjs::baseIsCharge/baseIsFullAttack/baseFitsList (считается и Натиском, и Полной Атакой: запрет Физических Избеганий — combat/attack.mjs::markFullAttack; Таланты Берсерка и Натиска; Приёмы, разрешённые не обеим Базам, недоступны), module/sheets/attack/selection.mjs::computeBaseOptions (пилюля видна только носителю Таланта, закрыта Стойками без Натиска и Божественной Защитой); читается по ИМЕНИ Таланта ИЛИ по этому ключу"
  },
  "berserker.core.reprise": {
    label: "После успешной дополнительной атаки от Furious Assault (даже отменённой Избеганием) персонаж может тратить оставшиеся Реакции на Парирование…",
    source: "Reprise / Реприз",
    reader: "module/rules/full-attack-lock.mjs::lockAfterFuriousChild/physicalAvoidanceVerdict → module/combat/attack.mjs (успешная дополнительная атака Яростного Штурма открывает метку repriseOpen) → module/combat/defense.mjs::_performParry (Парирование после Полной Атаки разрешено; Уклонение — нет); читается по имени Таланта и по этому ключу"
  },
  "berserker.core.ridingTheBeast": {
    label: "В Ярости персонаж может пройти W+0, чтобы направить свои атаки на цель по своему выбору вместо ближайшего видимого врага.",
    source: "Riding the Beast / Верхом на Звере", reader: "module/combat/rage-behavior.mjs::processRageTurnStart (кнопка «Выбрать цель (W+0)» в напоминании начала Хода) → ::rideTheBeast (тест W+0 по W с +10 Ярости; успех — цель по выбору, провал — ближайший видимый враг) ← module/hooks.mjs (.wh-riding-beast-btn, раз на карточку, card-once ridingBeastTried). Токен принудительно не двигается и не атакует; читается по ИМЕНИ Таланта ИЛИ по этому ключу"
  },
  "berserker.core.vengeance": {
    label: "Убивая лидера/чемпиона Ненавистного врага в рукопашной, персонаж восстанавливает 1 Очко Бесчестия (1d5,",
    source: "Vengeance / Месть",
    reader: "module/rules/berserker-talents.mjs::vengeanceReward — module/combat/vengeance.mjs, вызывается из module/sheets/tabs/body.mjs::setDeceased (убийство рукопашным оружием по LAST_DAMAGE_WEAPON_FLAG); метки цели leaderOrChampion/lordMight ставит ГМ в меню «Настройки листа» (module/sheets/actor-sheet.mjs::_notableEntries)"
  },
  "berserker.core.woundedBeast": {
    label: "Если персонаж легко ранен, он увеличивает бонусы к WS и S от Ярости до +15; если тяжело или критически ранен — до +20.",
    source: "Wounded Beast / Раненный Зверь", reader: "module/rules/rage.mjs::woundedBeastBonus ← rules/character.mjs (проход после Уровня Ранения): в Ярости +5 к WS и S при лёгком ранении, +10 при тяжёлом/критическом — итого +15/+20; читается по ИМЕНИ Таланта (hasWoundedBeast, rules/predicates.mjs), не только по этому ключу"
  },
  // ── Социальные
  "social.core.balefulDirge": {
    label: "Действие: Свободное (Физическое, Ментальное). До начала следующего Хода персонажа все существа в 30м, слышащие его,",
    source: "Baleful Dirge / Мрачный Плач", reader: "module/combat/baleful-dirge.mjs::useBalefulDirge/resistBalefulDirge (кнопки) + module/rules/baleful-dirge.mjs::underBalefulDirge → predicates.mjs + rules/library/baleful-dirge.mjs (−10 кроме T)"
  },
  "social.core.cluesFromTheCrowds": {
    label: "Персонаж может потратить сутки на расспрос в толпах мира-улья. Целенаправленные поиски дают +10 к тестам Inquiry.",
    source: "Clues from the Crowds / Разговор с Толпой", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Clues from the Crowds / Разговор с Толпой»): галочка «+10» в окне теста Расспроса. Ставит игрок, когда персонаж провёл сутки в целенаправленных поисках в толпах мира-улья — само условие система не видит."
  },
  "social.core.coldHearted": {
    label: "Любые попытки соблазнения против персонажа автоматически проваливаются, и он получает +20 на встречные тесты W против Charm.",
    source: "Cold Hearted / Ледяное Сердце", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Cold Hearted / Ледяное Сердце»): module/rules/opposed-skill.mjs"
  },
  "social.core.contactNetwork": {
    label: "Используя Сеть Контактов, персонаж может использовать F вместо Inf для тестов Реквизиции, делая бросок по каждому миру с ячейкой отдельно,",
    source: "Contact Network / Сеть Контактов",
    reader: "module/rules/requisition-talents.mjs::requisitionTalentRules — галочка «F вместо Inf» (setChar fel) в тесте «Достать снаряжение»; бросок по каждому миру с ячейкой ведёт стол"
  },
  "social.core.coverUp": {
    label: "Персонаж может потратить Inf (Характеристику, не Очки), чтобы организовать ячейку тайных агентов с сетью информаторов. Inf 1 → ср.",
    source: "Cover Up / Работа под Прикрытием",
    reader: "module/rules/cover-up.mjs (таблица Inf 1–4 → Х-ки агентов и Уровень Реквизиции, hasCoverUp) + module/sheets/tabs/cover-up-panel.mjs — блок «ЯЧЕЙКИ АГЕНТОВ» на СОЦИУМе, ведомость флагом flags.warhammer-dbc.coverUpCells; Уровень Реквизиции справочный, в тест Реквизиции не входит; Inf персонажа не списывается"
  },
  "social.core.demagogue": {
    label: "Персонаж может воздействовать на до F.b×100 персонажей одновременно своими речами.",
    source: "Demagogue / Демагог", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Demagogue / Демагог»): module/rules/inspire-wrath.mjs"
  },
  "social.core.disturbingVoice": {
    label: "Персонаж получает +10 на тесты Intimidate, но −10 на все социальные взаимодействия (кроме запугивания) с пугливыми персонажами (большинство…",
    source: "Disturbing Voice / Пугающий Голос",
    reader: "Конструктор МЕХАНИКА (packs-src/talents/Социальные/Disturbing_Voice) — testMod +10 Intimidate, безусловный. −10 с «пугливыми» не читается — нет классификатора таких целей."
  },
  "social.core.enemy": {
    label: "Уровень: 1–3. Персонаж получает −10 ко всем социальным взаимодействиям с этой группой за уровень Таланта.",
    source: "Enemy / Враг",
    reader: "module/rules/social-talents.mjs::socialTalentRules (reader: читает по ИМЕНИ Таланта enemyTalentsOf(), не по этому capabilityKey) — −10 за Уровень (system.rating, 1–3) на социальный тест против цели из system.targets; цель — выделенный токен либо группа, выбранная в окне броска (rules/social-faction.mjs → ctx.socialFaction)."
  },
  "social.core.faceInACrowd": {
    label: "Персонаж может использовать F вместо A для тестов на Stealth в людных местах.",
    source: "Face in a Crowd / Лицо в Толпе",
    reader: "module/rules/situational-social-talents.mjs::situationalSocialRules — галочка в тесте Скрытности, переключает «Бросок с:» на F (setChar); «людное место» решает стол"
  },
  "social.core.goodReputation": {
    label: "Персонаж получает ещё +10 к тестам при работе с этой группой.",
    source: "Good Reputation / Хорошая Репутация",
    reader: "module/rules/social-talents.mjs::socialTalentRules (reader: читает по ИМЕНИ Таланта goodReputationTargetsOf(), не по этому capabilityKey) — ещё +10 на социальный тест против цели из system.targets (вместе со Связями +20); цель — выделенный токен либо группа, выбранная в окне броска (rules/social-faction.mjs)."
  },
  "social.core.inspireWrath": {
    label: "За Полное Действие персонаж может пройти Charm+0, чтобы дать аудитории Талант Hatred против определённой группы. Воздействует на до F.",
    source: "Inspire Wrath / Вдохновить Гнев",
    reader: "module/apps/talent-actions.mjs (кнопка на листе Таланта) → module/combat/inspire-wrath.mjs::startInspireWrath (выцеленные слушатели ≤ F.b×10 / ×100 с Demagogue — rules/inspire-wrath.mjs; Charm+0; успех — временный Hatred слушателям через combat/gm-relay.mjs, читает его rules/hatred.mjs); снятие «до конца сцены» — endInspiredWrathOnSceneEnd в apps/game-session.mjs; срок книга не называет — решение стола"
  },
  "social.core.mimic": {
    label: "Изучив тембр голоса цели как минимум час, персонаж может сойти за неё через встречный Deceive+0 vs Scrutiny−10 (или Scrutiny+0,",
    source: "Mimic / Мимик", reader: "module/rules/library/target-social-talents.mjs (галочка Scrutiny −10 у слушателя, цель — носитель; источник targetSocialTalents в rules/sources.mjs)"
  },
  "social.core.peer": {
    label: "Персонаж получает +10 ко всем социальным взаимодействиям с выбранной группой.",
    source: "Peer / Связи",
    reader: "module/rules/social-talents.mjs::socialTalentRules (reader: читает по ИМЕНИ Таланта peerTargetsOf(), не по этому capabilityKey) — +10 на социальный тест против цели из system.targets; цель — выделенный токен либо группа, выбранная в окне броска (rules/social-faction.mjs → ctx.socialFaction)."
  },
  "social.core.pityTheWeak": {
    label: "Персонаж получает +10 на Command, Commerce, Deceive и Intimidate против целей слабее его в данной ситуации,",
    source: "Pity the Weak / Жалкие Слабаки",
    reader: "module/rules/situational-social-talents.mjs::situationalSocialRules — галочка «цель слабее в данной ситуации»: +10 Command/Commerce/Deceive/Intimidate, −10 Charm/Logic"
  },
  "social.core.polyglot": {
    label: "Пройдя Trade (Linguist)(I)−10, персонаж может понимать на базовом уровне незнакомые языки и проводить на них простейшие беседы.",
    source: "Polyglot / Полиглот", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Polyglot / Полиглот»): в окне теста Ремесла — галочка «Полиглот: понять незнакомый язык» с −10; при успехе персонаж понимает язык на базовом уровне. Ставит игрок, когда бросает Ремесло (Лингвист) ради чужого языка: специали…"
  },
  "social.core.unremarkable": {
    label: "Попытки идентифицировать персонажа среди других людей, описать его приметы или вспомнить черты лица выполняются со штрафом −20.",
    source: "Unremarkable / Непримечательный", reader: "module/rules/library/target-social-talents.mjs (галочка −20 на Awareness/Scrutiny/Inquiry против носителя; источник targetSocialTalents в rules/sources.mjs)"
  },
  "social.core.ventriloquist": {
    label: "Персонаж может говорить, не открывая рта, и даже проецировать свой голос, чтобы казалось, что он исходит из точки в пределах 2 м.",
    source: "Ventriloquist / Чревовещатель", reader: "ПРАВИЛО СТОЛА (решено за столом 29.11.2026, справка Аудита 04.12.2026): повествование, решает ГМ."
  },
  "social.core.warCry": {
    label: "В начале Хода персонаж может как Свободное действие провести боевой клич и получить рейтинг Страха 1 (или +1 к текущему) до начала следующег…",
    source: "War Cry / Боевой Клич",
    reader: "module/apps/talent-actions.mjs (кнопка «Боевой клич» на листе Таланта: +1 Усталости и временный ActiveEffect system.fearRating +1 до начала следующего Хода — module/combat/timed-effects.mjs::grantTimedEffect; снятие — onTimedEffectExpired/sweepTimedEffects в module/hooks.mjs); тест Страха врагов запускает стол"
  },
  // ── Оружейник
  "weaponsmith.core.batpackDump": {
    label: "Из лаз-оружия с модификацией Power Setting персонаж может провести длинную очередь с RoF 10, дав оружию +1d10 Dmg и свойство Storm(2).",
    source: "Batpack Dump / Выпуск Батареи",
    reader: "module/rules/batpack-dump.mjs (batpackAvailable: лаз-оружие с Power Setting; RoF 10, Storm 2, +1d10, −30 вне упора) + module/rules/power-setting.mjs (режимы Усиление/Перегрузка) — module/sheets/attack-dialog.mjs (галочка «Выпуск Батареи», переключатель Настройки Мощности), module/sheets/attack/dialog.mjs (rofMode full + rofCapOverride 10, блок сломанного оружия), module/combat/attack.mjs (Storm(2), +1d10, оружие system.destroyed), module/combat/weapon-mods.mjs (режимы Power Setting)"
  },
  "weaponsmith.core.bolterDrill": {
    label: "Успешные тесты персонажа на стрельбу Болт оружием получают +1 Успех.",
    source: "Bolter Drill / Болтерная Муштра", reader: "module/combat/attack.mjs::bolterDrillBonus"
  },
  "weaponsmith.core.fanning": {
    label: "Вооружённый револьвером в одной руке со свободной второй, персонаж может использовать револьвер в режиме длинной очереди с модификатором +0…",
    source: "Fanning / Быстрый Курок",
    reader: "Дубликат ключа — пак-предмет реально несёт capabilityKey weapon.fanningRevolver (см. эту запись выше), а не этот. Реализовано там: module/sheets/attack-dialog.mjs (fanningActive), module/rules/hands.mjs, module/combat/attack.mjs (opts.rofCapOverride)."
  },
  "weaponsmith.core.fieldAssembly": {
    label: "За полное действие персонаж может пересобрать один пистолет, винтовку или дл. винтовку, поменяв штык, прицел или комби-подствольник.",
    source: "Field Assembly / Полевая Сборка", reader: "module/combat/field-assembly.mjs::fieldAssemblyGate ← sheets/tabs/gear.mjs (installGearMod/uninstallGearMod) + rules/field-assembly.mjs: в бою штык/прицел на пистолете или ручном оружии — только с Талантом, полное действие (2 ОД) на оружие за Ход. Комби-подствольник — профиль оружия, его замена и перезарядка — вручную"
  },
  "weaponsmith.core.galvanicResonance": {
    label: "Попадая в цель из Гальванического оружия после любого прицеливания, персонаж узнаёт расчётные Т.b,",
    source: "Galvanic Resonance / Гальванический Резонанс", reader: "module/rules/gunsmith-talents.mjs::galvanicResonanceOn/galvanicResonanceText → заметка карточки атаки (combat/attack.mjs)"
  },
  "weaponsmith.core.igniter": {
    label: "При Избирательном выстреле из Фосфорного оружия оно получает доп. эффекты по цели: Голова — Blinding игнорирует визоры/авточувства;",
    source: "Igniter / Поджигатель",
    reader: "module/rules/gunsmith-talents.mjs (igniterZone, igniterFollowUp, IGNITER_NOTES), module/combat/attack.mjs (зона на кнопки свойств), module/combat/weapon-properties.mjs (data-wp-igniter), module/hooks.mjs::_applyWeaponPropEffect (голова — мимо визора, торс — переброс успеха, рука/нога — W+0 после загорания)"
  },
  "weaponsmith.core.irradiate": {
    label: "При стрельбе из Рад оружия персонаж может (до броска) либо удвоить рейтинг его свойства Felling,",
    source: "Irradiate / Облучить", reader: "module/rules/gunsmith-talents.mjs::irradiateMode — module/combat/attack.mjs (Felling ×2, breachNoDouble), module/combat/damage.mjs, module/combat/armor-properties.mjs (armorBreachOutcome)"
  },
  "weaponsmith.core.lensTuning": {
    label: "Потратив 5 минут на настройку лаз-оружия, персонаж даёт ему I.b зарядов. Любой атакой он может потратить 1 заряд,",
    source: "Lens Tuning / Настройка Линз", reader: "module/rules/gunsmith-talents.mjs::lensTuningShot — module/combat/attack.mjs (Felling и Precise на атаку, заряды), module/sheets/attack/talent-toggles.mjs (галочки)"
  },
  "weaponsmith.core.litanyOfCleaning": {
    label: "Тратя хотя бы 30 минут в сутки на тщательную чистку и смазывание оружия выбранного типа,",
    source: "Litany of Cleaning / Литания Чистки", reader: "module/rules/gunsmith-talents.mjs::litanyReliability — module/combat/attack.mjs (wp.reliabilityScore), module/sheets/attack/talent-toggles.mjs (галочка)"
  },
  "weaponsmith.core.meltdown": {
    label: "Имея лаз-оружие с улучшением Power Setting и металлический нож, за полудействие персонаж проходит Tech-Use+10.",
    source: "Meltdown / Расплавление",
    reader: "module/rules/meltdown.mjs (исходы теста) + module/rules/delayed-blast.mjs (очередь «взрыв через N Раундов») — module/combat/meltdown.mjs (startMeltdown: полудействие, Tech-Use+10, тайный бросок ГМа при 1–4 Успехах), module/combat/delayed-blast.mjs (отсчёт в начале Хода владельца, карточка взрыва 3d10+10 Pen 14 Blast 3, уничтожение батареи/оружия/ножа), module/hooks.mjs (updateCombat), module/apps/talent-actions.mjs (кнопка на листе Таланта)"
  },
  "weaponsmith.core.needlestorm": {
    label: "Персонаж может совершать Стрельбу на Подавление из Флешетного и Иглового оружия за полудействие вместо полного действия.",
    source: "Needlestorm / Иглошторм", reader: "module/rules/gunsmith-talents.mjs::suppressionActionType — module/sheets/attack/dialog.mjs (цена Подавления в ОД)"
  },
  "weaponsmith.core.plasmaExpertise": {
    label: "Плазменное оружие со свойством Overheats увеличивает Надёжность на 1 в руках персонажа.",
    source: "Plasma Expertise / Эксперт Плазмы",
    reader: "module/rules/damage-talents.mjs::plasmaExpertiseReliability — module/combat/attack.mjs (wp.reliabilityScore), weaponType plasma со свойством Overheats"
  },
  "weaponsmith.core.plasmaMastery": {
    label: "Реализовано: при стрельбе из плазменного оружия с активированным Maximal оно получает ещё +2 к Dmg, Pen (само). «Может дать +2 к радиусу Blast» / Blast (2) у оружия без Blast — выбор стрелка: отдельная галочка «Мастерство Плазмы» в окне атаки рядом с Максимальным режимом.",
    source: "Plasma Mastery / Мастерство Плазмы",
    reader: "module/rules/damage-talents.mjs::plasmaMasteryBonus — module/combat/attack.mjs (flatBonus и Pen) в Максимальном режиме плазмы: +2 Dmg и +2 Pen; радиус — module/rules/maximal-mode.mjs::maximalBlastRating (+2 при Blast, иначе Blast (2) без надбавок) по галочке окна module/sheets/attack-dialog.mjs (#atk-plasma-blast → opts.plasmaBlast)"
  },
  "weaponsmith.core.shocker": {
    label: "Попадая Избирательной атакой Гальванического оружия в голову (не в глаза/сочленения шеи), это попадание получает свойство Shocking.",
    source: "Shocker / Шокер", reader: "module/rules/gunsmith-talents.mjs::shockerGrantsShocking — module/combat/attack.mjs (shockerOn): Избирательное попадание Гальваническим оружием в голову добавляет свойство Shocking"
  },
  "weaponsmith.core.sparks": {
    label: "Попадая Дуговым оружием, персонаж бросает 2d10 и может заменить один из кубиков урона оружия или кубик свойства Haywire на больший из этих д…",
    source: "Sparks / Искры", reader: "module/rules/gunsmith-talents.mjs::sparksSwap — module/combat/attack-card.mjs (кнопка .wh-sparks-btn), module/hooks.mjs (обработчик); кубик Haywire не сделан"
  },
  "weaponsmith.core.tandem": {
    label: "За ¼ смены персонаж может встроить пистолет или винтовку в тяжёлое оружие, что позволяет стрелять любым из двух профилей.",
    source: "Tandem / Тандем",
    reader: "module/rules/tandem.mjs (hasTandem, профиль-тандем: ownFire + tandem, удвоенный Rld, штраф Надёжности −2 без Таланта) — module/combat/tandem.mjs (embedTandem/extractTandem), module/apps/talent-actions.mjs (кнопки «Встроить оружие в тяжёлое»/«Извлечь встроенное» на листе Таланта), module/combat/attack.mjs (tandemReliabilityPenalty); стрелять из встроенного — профилем окна атаки, парой с тяжёлым — Полный Огонь (rules/full-fire.mjs)"
  },
  "weaponsmith.core.wallop": {
    label: "При Избирательном выстреле с короткой дистанции или ближе из оружия со свойством Scatter оно получает Concussive на первое попадание (после…",
    source: "Wallop / Трепка", reader: "module/rules/gunsmith-talents.mjs::wallopConcussiveRating — module/combat/attack.mjs (wallopOn): Избирательный выстрел со Scatter с короткой дистанции добавляет Concussive по части тела"
  },
  "weaponsmith.core.weaponTech": {
    label: "Персонаж может увеличить Dmg и Pen плазменного, мельта или экзотического стрелкового оружия на I.b.",
    source: "Weapon-Tech / Тех-Оружейник", reader: "module/rules/gunsmith-talents.mjs::weaponTechShot — module/combat/attack.mjs (weaponTechBonus в Dmg и Pen), module/sheets/attack/talent-toggles.mjs (галочки)"
  },
  "weaponsmith.core.welder": {
    label: "Попадая Избирательной атакой из оружия со свойством Melta по машине и нанося непоглощённый урон,",
    source: "Welder / Сварщик", reader: "module/rules/gunsmith-talents.mjs::welderMarksHit — module/combat/attack.mjs (welderOn, welderPart), module/combat/vehicle.mjs (welderLine): доп. Критический Эффект 1d5+1 в выбранную часть машины; выбор части — module/sheets/attack-dialog.mjs (прицел по VEHICLE_AIM_TARGETS при цели-технике, aimTarget.vehiclePart)"
  },
  // ── Медик
  "medic.core.antivenom": {
    label: "За полудействие, потратив 3 дозы Детокса, 1 Очко Бесчестия и пройдя тест Scholastic Lore (Chymistry)(I)+0,",
    source: "Antivenom / Противоядие", reader: "module/combat/medic-chemistry.mjs::makeAntivenom/giveAntivenom ← sheets/tabs/drugs.mjs::applyDrug (иммунитет к яду, rules/medic-chemistry.mjs::antivenomImmune)"
  },
  "medic.core.butAScratch": {
    label: "Персонаж автоматически проходит тесты на Первую Помощь легко раненным персонажам.",
    source: "But a Scratch / Просто Царапина",
    reader: "module/sheets/tabs/healing.mjs applyHealing() — autoPass в режиме firstAid, когда lvl.key === \"light\""
  },
  "medic.core.butcher": {
    label: "Персонаж автоматически проходит тесты на лечение бесполезных конечностей и ампутацию при помощи Нартеция.",
    source: "Butcher / Мясник",
    reader: "module/sheets/tabs/healing.mjs butcherAutoPass() — applySetLimb (Бесполезная конечность, wdbc-x1nz.2.99) и applyAmputate; только с галочкой «Нартецием» (по умолчанию стоит, если у медика есть предмет Нартеций). Extreme (9) и Precise Нартеция — записи «Свойство атаки» Таланта с областью name:Нартеций (rules/resolve-test.mjs attackScopeApplies); Кровотечение при непоглощённом уроне в «Сочленение / Шея» — module/combat/damage.mjs (wdbc-x1nz.2.101)"
  },
  "medic.core.cook": {
    label: "Имея набор разнообразных химикатов, персонаж может потратить Очко Бесчестия и за 5 минут приготовить I.b смесей,",
    source: "Cook / Повар", reader: "module/combat/medic-chemistry.mjs::cookMixes/giveCookMix — смесь утоляет зависимость (startWithdrawal)"
  },
  "medic.core.councilium": {
    label: "Персонаж удваивает максимум ассистентов для любого теста лечения (до 4 для Первой Помощи),",
    source: "Councilium / Консилиум",
    reader: "module/sheets/tabs/healing.mjs withAssistants() + applyHealing() — поле «Ассистентов» диалога Лечения: +10 к Порогу за каждого, максимум удваивается (4), пациент +2 Раны за ассистента; rules/medic-talents.mjs"
  },
  "medic.core.deepDetox": {
    label: "Потратив 2 дозы Детокса и 1 дозу Стимма, персонаж тестом Trade(Chymist)+0 готовит дозу глубокой детоксикации против определённого наркотика.",
    source: "Deep Detox / Глубокая Детоксикация", reader: "module/combat/medic-chemistry.mjs::makeDeepDetox/giveDeepDetox — снятие пост-эффекта и Оглушение"
  },
  "medic.core.fastStitches": {
    label: "Персонаж может провести тест на Первую Помощь как одно полное действие, но считает свой I.b вдвое ниже (окр.▲) для эффективности.",
    source: "Fast Stitches / Быстрые Стежки",
    reader: "module/sheets/tabs/healing.mjs applyHealing() firstAid — переключатель #heal-fast-stitches: I.b медика вдвое ниже (окр.▲), rules/medic-talents.mjs::fastStitchesIb. Время (полное действие/полудействие с Нартецием) не считается"
  },
  "medic.core.fieldSurgeon": {
    label: "Персонаж может проводить тесты Medicae, обычно требующие полноценной госпитализации, «в поле» со штрафом −20.",
    source: "Field Surgeon / Полевой Хирург",
    reader: "module/sheets/tabs/healing.mjs fieldSurgeryOf() + rules/medic-talents.mjs::fieldSurgery — Хирургия Гангрены, Пришивание и Бионика требуют операционной (галочка «Есть операционная» в диалоге Лечения); без неё операция запрещена, а с Талантом идёт «в поле» со штрафом −20 (решение владельца 24.10.2026)"
  },
  "medic.core.frontlineMedic": {
    label: "За полное действие персонаж может подвигаться на до дистанции Натиска (считается Натиском) к союзнику и сделать одно из: остановить Кровотеч…",
    source: "Frontline Medic / Фронтовой Медик", reader: "запись kind:script на Таланте → module/combat/frontline-medic.mjs::useFrontlineMedic (2 ОД, бюджет пути Натиска; Кровотечение — healing.mjs stopBleeding apCost:0/autoPass, тушение A+20 — extinguish.mjs, Химия — drugs.mjs::applyDrug, Быстрые Стежки — Первая Помощь, Калечение — Medicae+0 с Нартецием). Не смоделировано: переноска на плече (карточка), Piercing (нет Состояния)"
  },
  "medic.core.hookUp": {
    label: "Персонаж может дать −30 на свой тест крафта наркотиков, чтобы уменьшить вдвое (окр.▼) их минимальное опасное количество применений в неделю…",
    source: "Hook Up / Крючок",
    reader: "module/apps/craft-workshop.mjs _resolve (галочка «Крючок (−30)» проекта Химии) + rules/drug-doses.mjs hookUpCraftMod/hookUpMinDose/isHookedUp — метка flags.hookUp на предмете-наркотике (чекбокс на листе наркотика): лимит доз ÷2 ▼ (sheets/tabs/drugs.mjs weeklyDoseCheck), успешный тест Зависимости перебрасывается (rollAddictionTest)"
  },
  "medic.core.masterChirurgeon": {
    label: "Персонаж получает +10 на все тесты Medicae на лечение, и его пациенты восстанавливают +2 Раны от его Первой Помощи и любого другого лечения.",
    source: "Master Chirurgeon / Мастер-Хирургеон", reader: "module/sheets/tabs/healing.mjs applyHealing — +2 к восстановленным Ранам в каждом исходе лечения (rules/medic-talents.mjs::masterChirurgeonWounds), рядом с надбавкой Консилиума; +10 Medicae — запись testMod на Таланте"
  },
  "medic.core.placebo": {
    label: "За полудействие персонаж может ввести что-то другому и пройти комбинированный тест Deceive(I)+0 и Medicae(I)−10,",
    source: "Placebo / Плацебо", reader: "module/combat/medic-chemistry.mjs::usePlacebo ← rules/situational.mjs::fatiguePenalty, rules/character.mjs (урон в Характеристики), rules/crit-penalties.mjs (placeboNow)"
  },
  "medic.core.poisoner": {
    label: "Нанося Избирательное попадание оружием со свойством Toxic или заряженным ядом, цель должна перебрасывать успешные тесты против этого яда,",
    source: "Poisoner / Отравитель",
    reader: "module/combat/weapon-properties.mjs buildTargetEffectButtons (data-wp-poisoner, только Избирательное попадание ядом, выставляет combat/attack.mjs) + module/hooks.mjs _applyWeaponPropEffect — переброс успешного теста цели против яда, урон яда дважды (лучший)"
  },
  "medic.core.radicalTreatment": {
    label: "Проводя Первую Помощь, персонаж может дать тесту дополнительно −10/−20/−30, но при Успехе восстановить цели дополнительно +1/2/3 Раны соотве…",
    source: "Radical Treatment / Радикальное Лечение",
    reader: "module/sheets/tabs/healing.mjs applyHealing() firstAid — выпадающий список #heal-radical (−10/−20/−30 → +1/+2/+3 Ран при Успехе), rules/medic-talents.mjs::radicalTreatment"
  },
  "medic.core.reanimate": {
    label: "Раз за бой/сцену персонаж может потратить Очко Бесчестия и за полное действие вернуть к жизни труп на расстоянии касания, подняв Раны до 0,",
    source: "Reanimate / Реанимировать",
    reader: "module/combat/reanimate.mjs runReanimate() — режим «Реанимировать труп» диалога Лечения; момент смерти — flags.deceasedAt (sheets/tabs/body.mjs::setDeceased). Голова/варп-оружие — самоподтверждение галочкой"
  },
  "medic.core.restitching": {
    label: "Персонаж может повторить попытку Первой Помощи, если предыдущая была неудачной и прошла не более I.b минут назад (в т.ч.",
    source: "Restitching / Перешивание",
    reader: "module/sheets/tabs/healing.mjs canRestitch() + applyHealing() firstAid — метки wounds.firstAidAt/firstAidFailed на пациенте (game.time.worldTime); rules/medic-talents.mjs::restitchingAllowed"
  },
  "medic.core.surgicalPrecision": {
    label: "Перед нанесением урона от одиночной Избирательной атаки по биологической цели персонаж может пройти тест Medicae−10 и получить +1 Dmg за каж…",
    source: "Surgical Precision / Хирургическая Точность",
    reader: "module/combat/surgical-precision.mjs (кнопка Избирательной атаки, правит «Применить урон» в карточке) + rules/surgical-precision.mjs — Medicae−10 (комбинированный с Lore для не-людей), +1 Dmg за нечётный Успех. Паралич вместо убийства — решает стол"
  },
  "medic.core.tolerance": {
    label: "Персонаж увеличивает минимальное опасное количество применений в неделю для всех наркотиков на 1. Этот Талант можно брать до P.b раз.",
    source: "Tolerance / Толерантность", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Tolerance / Толерантность»): module/rules/drug-doses.mjs"
  },
  "medic.core.torturer": {
    label: "Проводя пытки или ассистируя в них, персонаж может пройти тест Medicae−10 и при Успехе дать жертве −3×Успехи на её встречные тесты;",
    source: "Torturer / Мучитель",
    reader: "module/apps/torture.mjs resolveTorture() + torturerHolders() — общий диалог Пытки (кнопка «Пытка» на вкладке Боя): тест Medicae−10 владельца (сам или ассистент), −3×Успехи на встречный тест жертвы, при неудаче пытки — подсказка «без урона»; rules/torture.mjs. Урон жертве и её пригодность к пыткам общий диалог не считает (ГМ)"
  },
  "medic.core.triage": {
    label: "Персонаж может оказывать медицинский уход до 10×I.b пациентам в смену (8 часов).",
    source: "Triage / Триаж", reader: "module/rules/medic-chemistry.mjs::triageCap ← sheets/tabs/healing.mjs::assignCare"
  },
  // ── Лидерство
  "leadership.core.adjutant": {
    label: "Командир персонажа может до ½I.b (окр.▲) раз за бой перебросить тест Командования и раз в Раунд — любой тест Lore для распознания событий на…",
    source: "Adjutant / Адъютант", reader: "module/rules/adjutant.mjs (wdbc-sk8s) — источник правил \"adjutant\" в sources.mjs"
  },
  "leadership.core.airOfAuthority": {
    label: "Персонаж может применять Command (и Intimidate на подчинённых) на до F.b×20 целей одновременно. Его Миньоны-люди получают +10 Лояльности.",
    source: "Air of Authority / Аура Власти", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Air of Authority / Аура Власти»): module/apps/mechanics.mjs; module/rules/leadership-talents.mjs::commandTargetLimit; module/sheets/tabs/command.mjs; module/combat/command-state.mjs::subordinatesOf"
  },
  "leadership.core.backToBack": {
    label: "Успешно совершив Команду, персонаж может получить Трейт Fanatic и дать его до ½F.b (окр.",
    source: "Back to Back / Спиной к Спине", reader: "module/combat/fanatic-redirect.mjs::grantFanaticTrait (раздача Fanatic), fanaticInterceptCandidates → attack-card.mjs кнопка «Перехват» (перенос урона, раз в Раунд без Реакции — rules/cooldown.mjs)"
  },
  "leadership.core.battleSigns": {
    label: "Отряд персонажа может общаться его языком жестов, если «говорящий» в поле зрения «слушающего». Передаются только простые концепты;",
    source: "Battle Signs / Боевые Жесты", reader: "module/rules/command.mjs::battleSignsReach ← commandBlockReason (Оглохший получает Команды жестами)"
  },
  "leadership.core.bravado": {
    label: "Персонаж считает свой уровень Риска на 1 выше реального, если он не равен 1.",
    source: "Bravado / Бравада", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Bravado / Бравада»): module/rules/leadership-talents.mjs::bravadoRiskLevel; module/sheets/squad-sheet.mjs::_effectiveRisk"
  },
  "leadership.core.bringItDown": {
    label: "Давая Короткую Команду на бонус к попаданию по цели Размером 2+, персонаж может уменьшить бонус на 20, чтобы дать +1d10 Dmg по этой цели,",
    source: "Bring It Down! / Валите Это!", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Bring It Down! / Валите Это!»): module/rules/leadership-talents.mjs::bringItDownAccuracyPenalty/bringItDownStacksFor; module/sheets/squad-sheet.mjs::_commandRoll; module/rules/command-effects.mjs::shortCommandBonus; module/sheets/attack/dialog.mjs; module/combat/attack.mjs"
  },
  "leadership.core.camaraderie": {
    label: "В начале миссии персонаж поднимает Слаженность отряда до +20, даже если ведёт этих солдат впервые,",
    source: "Camaraderie / Дружество", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Camaraderie / Дружество»): module/rules/leadership-talents.mjs::camaraderieStartCohesion; module/sheets/squad-sheet.mjs::_startMission"
  },
  "leadership.core.dutyAboveAll": {
    label: "Если персонаж — Лидер отряда, Конфликты между членами отряда не понижают его Слаженность (постоянную и во время миссии).",
    source: "Duty Above All / Долг Превыше Всего", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Duty Above All / Долг Превыше Всего»): module/rules/leadership-talents.mjs::dutyAboveAllBlocks; module/sheets/squad-sheet.mjs::_changeCohesion; module/constants/squad.mjs::COHESION_EVENTS"
  },
  "leadership.core.eloquence": {
    label: "Отдавая Команду на языке с Linguistics +10 и выше, персонаж получает +5 на эту Команду за каждый уровень продвижения выше +0,",
    source: "Eloquence / Красноречие", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Eloquence / Красноречие»): module/rules/leadership-talents.mjs::eloquenceCommandBonus/eloquenceRiskCapBonus; module/rules/sources.mjs"
  },
  "leadership.core.fanOut": {
    label: "В начале боя сразу после бросков Инициативы персонаж может пройти Command (P)+0 (с бонусами Слаженности),",
    source: "Fan Out! / Разбежаться!", reader: "module/combat/fan-out.mjs::useFanOut ← rules/speed-talents.mjs::hasSpeedTalent (метка fanOutReposition = id боя)"
  },
  "leadership.core.fieldExecution": {
    label: "Когда подчинённый в Шоке/Подавлен/запуган/отступает, персонаж может пройти Intimidate(W)+0 vs W+0 против него и при успехе атаковать его как…",
    source: "Field Execution / Полевая Казнь", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Field Execution / Полевая Казнь»): module/combat/field-execution.mjs::rollFieldExecutionContest; module/combat/intimidate.mjs::rollIntimidateContest"
  },
  "leadership.core.frontlineCommander": {
    label: "Если персонаж не дальше от ближайшего врага, чем любой из его подчинённых, он может перебрасывать тесты на Command. Связанный в рукопашной,",
    source: "Frontline Commander / Фронтовой Командир", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Frontline Commander / Фронтовой Командир»): module/rules/leadership-talents.mjs; module/sheets/squad-sheet.mjs::_commandApCost; module/combat/facing.mjs"
  },
  "leadership.core.intoTheJawsOfHell": {
    label: "Если персонаж сражается рядом с подчинёнными, все они автоматически проходят тесты Морали, кроме вызванных им самим.",
    source: "Into the Jaws of Hell / В Самое Пекло", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Into the Jaws of Hell / В Самое Пекло»): module/rules/leadership-talents.mjs::intoTheJawsOfHellActive; module/combat/fear.mjs; module/sheets/tabs/disorders.mjs; module/combat/suppression.mjs; module/combat/attack-card.mjs; module/combat/intimidate.mjs; module/combat/field-execution.mjs; module/rules/leadership-talents.mjs::anyIntoTheJawsOfHellHolderExists"
  },
  "leadership.core.ironDiscipline": {
    label: "Все подчинённые персонажа могут перебрасывать проваленные тесты Морали, кроме вызванных самим персонажем. Работает даже без персонажа рядом.",
    source: "Iron Discipline / Железная Дисциплина", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Iron Discipline / Железная Дисциплина»): module/rules/leadership-talents.mjs::ironDisciplineRerollRules; module/rules/sources.mjs; module/rules/adjutant.mjs::subordinatesOf; module/rules/hatred.mjs"
  },
  "leadership.core.livingLegend": {
    label: "Персонаж может использовать Inf вместо F во всех механиках командования и лидерства, если только его цель не имеет соразмерное Inf (начиная…",
    source: "Living Legend / Живая Легенда", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Living Legend / Живая Легенда»): module/rules/command-substitution.mjs"
  },
  "leadership.core.protege": {
    label: "Персонаж может выбрать одного подчинённого/Миньона и раз в Ход отдавать ему Личную Команду свободным действием,",
    source: "Protege / Протеже", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Protege / Протеже»): module/rules/leadership-talents.mjs::protegeFreeCommandActive/protegePenalty/protegeActivationPatch; module/sheets/squad-sheet.mjs::_commandApCost/_executeCommand"
  },
  "leadership.core.radiantPresence": {
    label: "Все союзники, способные видеть или слышать персонажа, получают +10 на тесты Морали, кроме вызванных самим персонажем.",
    source: "Radiant Presence / Блистательное Присутствие", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Radiant Presence / Блистательное Присутствие»): module/rules/radiant-presence-sight.mjs; module/combat/fear.mjs; module/sheets/tabs/disorders.mjs; module/combat/suppression.mjs; module/combat/attack-card.mjs; module/combat/intimidate.mjs; module/combat/field-execution.mjs; module/rules/leadership-talents.mjs::anyRadiantPresenceHolderExists"
  },
  "leadership.core.rally": {
    label: "Когда у отряда падает Слаженность и Лидер имеет Риск 3+, он может за Реакцию пройти Command (W)+0, и при Успехе отряд не теряет Слаженность.",
    source: "Rally / Сплотить", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Rally / Сплотить»): module/sheets/squad-sheet.mjs; module/rules/leadership-talents.mjs"
  },
  "leadership.core.rancor": {
    label: "Отдавая Команду против Ненавистных врагов или на защиту от них, персонаж получает +10 на эту Команду и +1 к максимуму Успехов от Риска.",
    source: "Rancor / Злопамятность", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Rancor / Злопамятность»): module/rules/leadership-talents.mjs; module/rules/sources.mjs; module/rules/hatred.mjs; module/sheets/squad-sheet.mjs::_effectiveRisk; module/sheets/tabs/disorders.mjs"
  },
  "leadership.core.voiceOfGod": {
    label: "До ½Inf.b (окр.▲) раз за бой, имея Риск 4+ и успешно отдавая Личную Команду, получатель также получает Очко Бесчестия,",
    source: "Voice of God / Глас Божий",
    reader: "module/combat/voice-of-god.mjs (wdbc-sk8s) — hasVoiceOfGod/voiceOfGodAvailable/applyVoiceOfGod; module/sheets/squad-sheet.mjs::_executeCommand (kind:\"short\", cKey:\"personal\")"
  },
  "leadership.core.warChant": {
    label: "В начале Хода Лидер может распевать боевую песнь: раздаёт все 3 эффекта Командного Присутствия всем подчинённым, что слышат песнь (макс. W.",
    source: "War Chant / Боевая Песнь", reader: "module/rules/leadership-talents.mjs (переброс Морали, +3 Intimidate) + module/combat/command-state.mjs::chantFor → rules/command-effects.mjs::effectivePresence (все 3 эффекта Присутствия, лимит W.b×2/×20); +1 Успех — sheets/squad-sheet.mjs::_executeCommand"
  },
  // ── Избегание
  "dodge.core.adrenalineRush": {
    label: "Один раз за бой или сцену персонаж может потратить Очко Бесчестия, чтобы восстановить все потраченные Реакции и потраченную дистанцию отскок…",
    source: "Adrenaline Rush / Прилив Адреналина",
    reader: "module/combat/adrenaline-rush.mjs (wdbc-ks1r/wdbc-2b93) — hasAdrenalineRush/adrenalineRushAvailable/applyAdrenalineRush восстанавливают Реакции И сбрасывают пул дистанции Отскока (recoil-pool.mjs::resetRecoilPool)"
  },
  "dodge.core.bladeReader": {
    label: "Реализовано (сверка главы 3): когда Финт удался против носителя, при сопротивлении предлагается переброс через Scrutiny(WS) (WS + Ранг Scrutiny); второй результат заменяет первый (combat/opposed-contest.mjs::resolveResistClick). НЕ покрыто: условие «Финт экзотическим оружием без Таланта на него» (Arms Master его снимает) система не проверяет — об этом предупреждает окно подтверждения.",
    source: "Blade Reader / Чтец Клинков",
    reader: "module/combat/opposed-contest.mjs (resolveResistClick)"
  },
  "dodge.core.bladeShield": {
    label: "Вооружённый оружием с Балансом 1+, персонаж может парировать им стрелковую атаку. Успех всегда блокирует только одно попадание независимо от…",
    source: "Blade Shield / Щит Клинков",
    reader: "module/combat/blade-shield.mjs hasBladeShield() — вместе с предметом-инструментом открывает кнопку Парирования психосилы на карточке манифестации (wdbc-bwf9); module/combat/defense.mjs (Парирование стрельбы; выстрел с Pen 6+ парируется только оружием с Power Field — bladeShieldPenNeedsPowerField, Sahara 62 п.3)"
  },
  // Инструмент Парирования психосил (wdbc-bwf9). Имя на ПРЕДМЕТЕ, а не на
  // акторе: книга разрешает отбивать силу не всякому носителю Таланта, а
  // конкретным клинком/щитом в руках — читается itemHasKey, не hasRuleFlag.
  "defence.psychicParryTool": {
    label: "Этим предметом можно парировать психосилы (с Талантом «Щит Клинков»)",
    source: "Книга Аэльдари, Путь Варлока (силовое эльдарское и психосиловое психокостяное оружие); Книга Жаб-Псайкеров (ноктиковый щит)",
    reader: "module/combat/blade-shield.mjs psychicParryTool() — ищет такой предмет среди занимающих руки"
  },
  "defence.psychicParryWeakens": {
    label: "В плохом качестве развеивает психосилу не полностью — снижает эPR за каждый успех",
    source: "Книга Жаб-Псайкеров, ноктиковый щит (Poor.Q)",
    reader: "module/combat/blade-shield.mjs canParryPsychic() — вместе с system.quality «poor»"
  },
  "dodge.core.bodyguard": {
    label: "Реализовано (сверка главы 3, решение владельца 18.10.2026): на карточке атаки по союзнику у носителя, стоящего в контакте с атакующим (на одной стороне с целью — по Disposition токена), появляется кнопка «Телохранитель: имя» — обычное Парирование носителя его Реакцией и его оружием, в карточке «за союзника». Парирование стрельбы проверяется уже относительно телохранителя: контакт со стрелком либо Талант на парирование стрельбы (Щит Клинков, Отбить Выстрел) — combat/bodyguard.mjs, combat/attack-card.mjs, combat/attack.mjs, hooks.mjs. НЕ покрыто: «союзник» = та же Disposition токена (допущение); без токенов кнопок нет; снятые попадания система не переносит на карточку цели — как у обычного Парирования, исход читается по тексту карточки.",
    source: "Bodyguard / Телохранитель",
    reader: "module/combat/bodyguard.mjs; module/combat/attack-card.mjs (defenseSection); module/combat/attack.mjs; module/hooks.mjs (.wh-parry-btn); module/combat/defense.mjs (_performParry, forAlly)"
  },
  "dodge.core.bulwark": {
    label: "Реализовано (сверка главы 3): Парирование ручным щитом получает Преимущество (бросок ×2, лучший — тот же приём, что «может перебрасывать» у Ненависти); Баланс щита для проверок Щита Клинков и Отбить Выстрел считается не ниже 1, сам модификатор Баланса Парирования остаётся настоящим (combat/defense.mjs::_performParry, parryProfile; rules/dodge-talents.mjs). НЕ покрыто: «двигаться с каплевидными щитами как с круглыми, с башенными как с каплевидными» — ограничения подвижности щитов в системе не моделируются, решает стол.",
    source: "Bulwark / Оплот",
    reader: "module/combat/defense.mjs (_performParry, parryProfile); module/rules/dodge-talents.mjs (talentBalance)"
  },
  "dodge.core.catfall": {
    label: "Реализовано (сверка главы 3, решение владельца 18.10.2026): в Падении высота в расчёте урона уменьшается на A.b, Группирование получает +20, носитель не становится Лежачим, а весь урон падения идёт в одну случайную ногу (d2, кнопка применения урона с локацией) — combat/movement-actions.mjs::_resolveFallDamage, combat/fall-damage.mjs, rules/dodge-talents.mjs. НЕ покрыто: книга не называет, одна нога или обе, — «в одну ногу» выбрано владельцем; проверка «Успехов Группирования больше высоты — без урона» идёт по полной высоте падения, а не по уменьшенной (допущение).",
    source: "Catfall / Кошачье Приземление",
    reader: "module/combat/movement-actions.mjs (_resolveFallDamage); module/combat/fall-damage.mjs; module/rules/dodge-talents.mjs"
  },
  "dodge.core.caution": {
    label: "Реализовано (сверка главы 3): кнопка «Осторожность» на вкладке БОЙ: ментальное полудействие (1 ОД), считается Концентрацией (лимит Концентраций за Ход), раз в Ход даёт +1 универсальную Реакцию (combat/caution.mjs, rules/dodge-talents.mjs). НЕ покрыто: Реакция не «временная» — книга срока не называет, она лежит в общем пуле до конца Раунда как любая другая.",
    source: "Caution / Осторожность",
    reader: "module/combat/caution.mjs; module/sheets/tabs/combat.mjs; module/sheets/character-context.mjs; templates/actor/parts/tab-combat.hbs"
  },
  "dodge.core.chomper": {
    label: "Реализовано (сверка главы 3): если у цели есть Талант и атака Укус, на карточке рукопашной атаки кнопка «Парировать укусом (Кусака)» — Парирование оружием укуса, как будто у него Баланс 0 (combat/defense.mjs::_performParry, biteAsBalanceZero). После удачного — строка про попадания в голову и кнопка «Обезоружить атакующего» (открывает Состязание «Обезоружить» против него). НЕ покрыто: попадания, не отменённые Парированием, система сама в голову не переносит (карточка атаки уже написана) — подсказка в карточке; «выбить только парированное оружие» решает стол; общие правила безоружного Парирования (штраф против вооружённого атакующего) не отключаются — книга для Кусаки исключения не называет (допущение).",
    source: "Chomper / Кусака",
    reader: "module/combat/defense.mjs (_performParry, biteAsBalanceZero); module/combat/attack-card.mjs; module/hooks.mjs (.wh-chomper-disarm-btn)"
  },
  "dodge.core.combatMaster": {
    label: "Реализовано (сверка главы 3): в окне рукопашной атаки по носителю строки «Числ. перевес 2к1» (+10) и «3к1» (+20) гасятся (sheets/attack/mods.mjs — общий механизм immuneFlag цели, возможность dodge.core.combatMaster). Прочие бонусы атаки не затронуты. Пилот Шагохода с этим Талантом поворачивает машину чаще — это отдельное правило (combat/walker.mjs, rules/walker.mjs).",
    source: "Combat Master / Мастер Боя",
    reader: "module/sheets/attack/mods.mjs (гашение строк «Числ. перевес»)"
  },
  "dodge.core.counterfeint": {
    label: "Реализовано (сверка главы 3): в карточке Финта против носителя среди вариантов сопротивления появляется Awareness(P) (combat/opposed-contest.mjs::registerContest). НЕ покрыто: «не получает бонусы на этот тест от оружия» — бонусы оружия во встречные тесты Состязаний система вообще не добавляет, отключать нечего.",
    source: "Counterfeint / Контрфинт",
    reader: "module/combat/opposed-contest.mjs (registerContest)"
  },
  "dodge.core.deflectShot": {
    label: "Реализовано (сверка главы 3, решение владельца 18.10.2026): кнопка Парирования на карточке стрелковой атаки без контакта со стрелком работает у носителя с оружием Баланса 1+ (щиты с Оплотом считаются Баланса 1), если снаряд подходит — метательное (класс thrown), луки/арбалеты (lowtech, не рукопашное), ракеты и пусковые (rocket/launcher); степени снимают попадания как у обычного Парирования (не «одно попадание» Щита Клинков); 5+ Успехов на гранате — строка «отбить обратно» (combat/defense.mjs::_performParry, rules/dodge-talents.mjs::deflectableProjectile). НЕ покрыто: признака «дозвуковой» в данных нет — классификация по классу/типу оружия; бросок гранаты обратно — вручную.",
    source: "Deflect Shot / Отбить Выстрел",
    reader: "module/combat/defense.mjs (_performParry, deflectMode; 5+ Успехов — deflectedGrenadeHtml); module/rules/dodge-talents.mjs (deflectableProjectile)"
  },
  "dodge.core.escapeArtist": {
    label: "Реализовано (сверка главы 3): в окне Состязания «Выкрутиться» штрафы теста (Размер, Сжать и прочие, что видит окно) уменьшаются на A.b×5, Успехи удваиваются, а при штрафе ниже A.b×3 тест бросается дважды, берётся лучший (combat/techniques.mjs, combat/grapple.mjs::grappleTechDef, rules/dodge-talents.mjs::escapeArtistRelief). НЕ покрыто: «тесты против Snare» — собственного теста против Snare в системе нет (только свойство оружия); «переброс» реализован как «бросить дважды, лучший» (допущение).",
    source: "Escape Artist / Освобождение от Пут",
    reader: "module/combat/techniques.mjs (_showContestDialog); module/combat/grapple.mjs (grappleTechDef); module/rules/dodge-talents.mjs (escapeArtistRelief)"
  },
  "dodge.core.flip": {
    label: "Реализовано (сверка главы 3): когда у носителя Состояние «Повален» появляется (сбили Повалить, Напролом, критом, падением на Трудном Ландшафте), в чат падает карточка с кнопкой «Кувырок: Acrobatics+0» — успех снимает Повален без траты действия (combat/flip.mjs, hooks.mjs updateActor). «Лечь» по своей воле Кувырок не предлагает. НЕ покрыто: «продолжить движение, как будто тест Трудного Ландшафта пройден» — токен двигает игрок, это на столе.",
    source: "Flip / Кувырок",
    reader: "module/combat/flip.mjs; module/hooks.mjs (updateActor, .wh-flip-btn); module/combat/movement-actions.mjs (declareProne)"
  },
  "dodge.core.flourishDance": {
    label: "Реализовано (сверка главы 3): кнопка «Размашистый Танец» на вкладке БОЙ (цель под прицелом): 1 ОД либо «как часть движения» (0 ОД), система бросает Dancer(A)+0 за танцора и Awareness(P)+0 за цель, при победе на танцоре ставится штраф −5 за каждый его Успех на все атаки цели по танцору до начала его следующего Хода; в окне атаки цели строка «Размашистый Танец цели» (combat/flourish-dance.mjs, sheets/attack/mods.mjs). НЕ покрыто: плащ, свободная рука и «цель в пределах A.b м» — решает стол; штраф действует на атаки именно той цели, против которой танцевали.",
    source: "Flourish Dance / Размашистый Танец",
    reader: "module/combat/flourish-dance.mjs; module/sheets/attack/mods.mjs (flourishPenaltyAgainst); module/sheets/tabs/combat.mjs"
  },
  "dodge.core.hardTarget": {
    label: "Когда персонаж совершает Верховую Атаку, Натиск или Бег, вся стрельба по нему получает −10 до начала его следующего Хода. Реализовано (wdbc-1rno.30): метка fastMoveThisTurn (HUD-кнопки Бега/Натиска и бросок атаки с Базой Натиск/Верховая Атака), строка «Трудная Цель −10» в окне стрельбы по носителю; гасят Зенитное, Прицел на Упреждение и Предсказатель Движения. Талант у СКАКУНА при Верховой Атаке всадника не переносится — метку ставит только сам атакующий.",
    source: "Hard Target / Трудная Цель", reader: "module/rules/hard-target.mjs — hardTargetPenalty; module/sheets/attack-dialog.mjs (hardTargetMod)"
  },
  "dodge.core.highGuard": {
    label: "Реализовано (сверка главы 3): Вольт (кнопка «Вольт» и Отскок из рукопашной) бросает Parry(WS) вместо Acrobatics(A) и прибавляет модификатор Баланса экипированного рукопашного оружия; в карточке подпись «Высокая Защитная Стойка». Если оружием нельзя парировать (Баланс −2), Вольт идёт обычной Acrobatics (combat/movement-actions.mjs::_rollVaultContest, rules/dodge-talents.mjs). НЕ покрыто: прочие бонусы Парирования (Стойка, Защитное и т. п.) в Вольт не входят — книга говорит только о модификаторах Баланса.",
    source: "High Guard / Высокая Защитная Стойка",
    reader: "module/combat/movement-actions.mjs (_rollVaultContest, declareVault, rollRecoilVault); module/rules/dodge-talents.mjs"
  },
  "dodge.core.meatShield": {
    label: "Реализовано (сверка главы 3): когда носитель держит другого в Захвате (он Атакующий), все попадания по нему из сектора 180° (±90°) со стороны захваченного — и Избирательные тоже — достаются захваченному (combat/grapple.mjs::grappleCoverPartner, inGrappleCoverArc). Общее правило Борьбы (укрытие друг для друга ±45° и только для не-Избирательных) осталось для остальных. НЕ покрыто: сектор считается по центрам токенов; без токенов на сцене перенаправления нет.",
    source: "Meat Shield / Живой Щит",
    reader: "module/combat/grapple.mjs (grappleCoverPartner, inGrappleCoverArc); module/combat/attack.mjs"
  },
  "dodge.core.pirouette": {
    label: "Реализовано (сверка главы 3): в карточке Состязания «Напролом» против носителя — кнопка «Пируэт: Acrobatics+0, без Реакции»; успех — Напролом против него не удаётся (combat/opposed-contest.mjs::resolvePirouetteClick). Против Тарана машины — кнопка «Пируэт (Acrobatics+0)» на карточке Тарана рядом с Виражом (combat/vehicle.mjs::_resolveRam, combat/opposed-contest.mjs::resolveRamPirouette): успех — машина цель не задела (урон со своей карточки не применять). НЕ покрыто: смещение в сторону — стол; применение урона Тарана после успешного Пируэта игрок не применяет сам.",
    source: "Pirouette / Пируэт",
    reader: "module/combat/opposed-contest.mjs (registerContest, resolvePirouetteClick, resolveRamPirouette); module/combat/vehicle.mjs (_resolveRam); module/hooks.mjs (.wh-ram-pirouette-btn)"
  },
  "dodge.core.salto": {
    label: "Реализовано частично. +P.b к пределу Отскока в Раунде — кодом (wdbc-9wvm, combat/recoil-item-bonuses.mjs). НЕ смоделировано: раз в Ход бесплатное Уклонение от шаблона со свойством Linger — в системе нет события «персонаж пересёк оставшийся шаблон», на которое его можно было бы повесить; уклониться от Linger-шаблона бесплатно игрок и ГМ отмечают сами.",
    source: "Salto / Сальто",
    reader: "module/combat/recoil-item-bonuses.mjs (saltoBonus); Linger раз в Ход — module/regions/linger-zone.mjs::saltoEvades"
  },
  "dodge.core.slipAway": {
    label: "Реализовано (сверка главы 3, доработка 25.10.2026): раз в Раунд на Уклонении от атаки Захватом — «+30» до броска или переброс ПОСЛЕ провала (кнопка на карточке, без второй Реакции); в Состязаниях и Борьбе («Выкрутиться» и прочие тесты A) — «+30» до броска либо переброс ПОСЛЕ провала кнопкой на карточке (combat/techniques.mjs::slipAwayContestReroll, раз в Раунд, ОД второй раз не тратятся) — combat/defense.mjs, combat/techniques.mjs, combat/grapple.mjs. НЕ покрыто: «игнорировать авто-ничью из-за Unnatural Characteristic» — встречные тесты Состязаний ничью по Unnatural вообще не разыгрывают, игнорировать нечего.",
    source: "Slip Away / Ускользнуть",
    reader: "module/combat/defense.mjs (_slipAwayChoice, slipRerollSectionHtml, _performDodge slipReroll), module/hooks.mjs (.wh-slip-reroll-btn, .wh-slip-contest-btn); module/combat/techniques.mjs (slipAwayContestReroll); module/combat/opposed-contest.mjs; module/combat/grapple.mjs"
  },
  "dodge.core.snapshot": {
    label: "Если в свой Ход персонаж подвигался не больше полудвижения, в конце Хода получает +1 ОД — смоделировано (wdbc-1rno, module/combat/snapshot.mjs, hooks.mjs::updateCombat, читает movement-actions.mjs::moveDegreeThisTurn). Категорию Хода ставят и кнопки Действий Движения, и честно измеренный путь токена: перетащил дальше Полудвижения — «подвигался больше» без всякого объявления (wdbc-l2urs, combat/path-limit.mjs::onMoveToken). НЕ смоделировано: ОД можно потратить только на выстрел по брошенному предмету и игнорируя ограничение атак Задержкой — в системе нет ни earmarked-подмножества ОД, ни кодового понятия «атака Задержкой» вообще, заводить оба под одну находку не оправдано; бонусное ОД тратится как обычное.",
    source: "Snapshot / Выстрел Навскидку", reader: "module/combat/snapshot.mjs"
  },
  "dodge.core.speedAwareness": {
    label: "Реализовано (сверка главы 3, решение владельца 18.10.2026): после Бега Реакции обычно закрыты до начала следующего Хода; у носителя Уклонение и Парирование (Избегания) остаются доступны, а при каждом таком Избегании спрашивается «сколько метров пробежал» (по умолчанию — полный Бег) и штраф −5 за каждые полные P.b м ставится сам (combat/defense.mjs, combat/action-economy.mjs::canSpendReaction, rules/dodge-talents.mjs). Сколько метров пробежал, теперь подставляет измеритель пути (wdbc-l2urs): токен перетащили при Беге — в диалоге уже стоит измеренное число (его можно поправить). НЕ покрыто: токен не двигали мышью (подвинули ГМ-скриптом, пробежали «в уме») — тогда по-прежнему полный Бег.",
    source: "Speed Awareness / Скоростная Внимательность",
    reader: "module/combat/defense.mjs (_speedAwarenessMod, _performDodge, _performParry); module/combat/action-economy.mjs (canSpendReaction); module/combat/path-limit.mjs (onMoveToken, ranMetersThisTurn)"
  },
  "dodge.core.stepAside": {
    label: "РЕАЛИЗОВАНО: эффект предмета system.reactions.defenseMax +1 — одна дополнительная Реакция, которую можно потратить только на Избегание (Уклонение/Парирование); восполняется в начале Хода (combat/action-economy.mjs::resetActionEconomy, effectiveDefenseReactionMax).",
    source: "Step Aside / Шаг в Сторону",
    reader: "module/combat/action-economy.mjs (resetActionEconomy, effectiveDefenseReactionMax); эффект предмета system.reactions.defenseMax +1"
  },
  // ── Стойкость
  "resilience.core.ablativeHardening": {
    label: "Реализовано частично (сверка главы 3): у брони поле «заряды прочности» (system.hardeningCharges); у носителя в строке брони на вкладке СНАРЯЖЕНИЕ — счётчик и кнопка «Обслужить (1 ч)»: заряды становятся равны I.b (выставление, не накопление сверх I.b — допущение; час работы система не меряет). Когда надетая броня теряет AP, носителю предлагается потратить заряд и проигнорировать потерю: Разъедающее (остаток рейтинга сверх AP всё равно бьёт тело), Касание Энтропии (до поглощения), потеря заряда аблативного мода брони, Моносеть (по 1 AP на всех участках). НЕ покрыто: пробитие брони AP не снижает (ставит лишь метку «пробита» для Sealed) — поэтому не гасится; снижение AP, которое ГМ вносит вручную, система не видит.",
    source: "Ablative Hardening / Аблативное Укрепление",
    reader: "module/combat/ablative-hardening.mjs (maintainArmorForHardening, offerHardeningSpend); module/combat/damage.mjs (_applyCorrosive, Касание Энтропии, аблативные моды, applyMonofilamentHit); module/data/item/armor.mjs (hardeningCharges); module/sheets/tabs/gear.mjs (.armor-hardening-btn); module/rules/resilience-talents.mjs (ablativeHardeningRefill, pickHardeningArmor)"
  },
  "resilience.core.armourMonger": {
    label: "Реализовано (сверка главы 3, решение владельца 18.10.2026): на вкладке БОЙ у носителя кнопка-тумблер «Броня обслужена сегодня» (час ухода игрок подтверждает сам); пока включена — +2 AP на всех шести участках тем же каналом надбавки AP (system.armorBonus в rules/character.mjs), метка гаснет в полночь по Календарю (часы Состояний). НЕ покрыто: сам час работы система не меряет; +2 получают все зоны, даже не закрытые бронёй; попадание в Глаз +2 не игнорирует (надбавка считается как естественная броня).",
    source: "Armour-Monger / Бронник",
    reader: "module/combat/armour-monger.mjs::toggleArmourMonger; module/combat/armour-monger.mjs::armourMongerClock; module/rules/resilience-talents.mjs::armourMongerBonus; module/rules/character.mjs (fxArmor); module/combat/condition-clock.mjs (CONDITION_CLOCK_HANDLERS)"
  },
  "resilience.core.decadence": {
    label: "Реализовано частично (сверка главы 3): +10 на тесты Зависимости от наркотиков — в т.ч. недельный тест доз (rollAddictionTest, тег addictionTest, источник правил resilienceTalents). НЕ покрыто: «+10 на тесты против негативных эффектов и пост-эффектов наркотиков» — у препаратов нет тестов на эффекты и пост-эффекты (единственный тест — Зависимость); «удваивает пределы накопленных провалов при алкоголе» — подсистемы алкоголя в системе нет.",
    source: "Decadence / Декаданс",
    reader: "module/sheets/tabs/drugs.mjs::rollAddictionTest; module/rules/resilience-talents.mjs::resilienceTalentRules; module/combat/alcohol.mjs applyAlcoholDrink + rules/alcohol.mjs (счётчик Провалов Алкоголя, пороги ступеней ×2)"
  },
  "resilience.core.dieHard": {
    label: "Реализовано (сверка главы 3, решение владельца 18.10.2026): (1) кубик Кровотечения в конце Хода носителя бросается дважды, берётся лучший — БОЛЬШИЙ (≤0 после Обескровливания — смерть), в карточке видны оба броска; (2) тест «смерть от шока» заведён для ВСЕХ: под текстом Критического Эффекта «Цель должна пройти тест на T+0, или умереть от шока» (11 строк critical-tables.mjs) и «…или умирает от остановки сердца» (C/Торс 9) появилась кнопка «Тест T+0 (смерть от шока)», провал убивает тем же путём, что Кровотечение/Удушье (killByCondition), у носителя тест перебрасывается — два броска, лучший (меньший). Кнопка есть и на карточке вторичного урона, и на пересчитанном Болью эффекте; раз на карточку; Изгнанному из Смерти не показывается. НЕ покрыто: тест на остановку Кровотечения (Лечение) и тест предела Обескровливания W+0 не перебрасываются — книга говорит о «тестах на Кровотечение», прочитано как кубик Кровотечения; Сердечный приступ из таблицы Шока Страха (кнопка «Тест T+0 — сердечный приступ») не перебрасывается — это другая таблица, не «смерть от шока»; несколько блоков эффекта в одной карточке делят отметку «тест брошен»; три строки таблиц «пройти тест на T+0, или получить Кровотечение» (critical-tables.mjs:77, 89, 130) — самое буквальное «тесты на Кровотечение» — кнопки теста не имеют, перебрасывать нечего.",
    source: "Die Hard / Крепкий Орешек",
    reader: "module/combat/condition-ticks.mjs (processConditionTurnEnd, bleedingRollCount); module/combat/shock-death.mjs (rollShockDeath); module/combat/crit-effect-parser.mjs (parseShockDeathTest, shockDeathButtonHtml); module/combat/damage.mjs; module/combat/secondary-crit.mjs; module/hooks.mjs (.wh-shock-death-btn); module/rules/resilience-talents.mjs (bleedingRollCount, bestBleedingRoll); module/combat/shock-death.mjs rollBleedingTest + crit-effect-parser.mjs bleedingTestButtonHtml (3 строки «T+0, или Кровотечение», .wh-crit-bleed-test-btn)"
  },
  "resilience.core.dropAndRoll": {
    label: "Реализовано (сверка главы 3): в окне «Потушить Горение» у носителя галочка «Падай и Перекатывайся (без теста)» — тушение автоматически, без броска, за полудействие, себя или цель в контакте; ложится потушенный (себя — носитель, другого — потушенный) [допущение: «соответственно»]. Без галочки — обычный тест Ag−20 / Ag+0. НЕ покрыто: согласие потушенного и его паника не проверяются (решает стол); «расстояние касания» = контакт токенов.",
    source: "Drop and Roll / Падай и Перекатывайся",
    reader: "module/combat/extinguish.mjs::extinguishBurning; module/combat/extinguish.mjs::showExtinguishDialog; module/rules/resilience-talents.mjs::dropAndRollProneTarget"
  },
  "resilience.core.eyeOfTheGods": {
    label: "Реализовано (сверка главы 3, решение владельца 18.10.2026): в конце конвейера урона считаются Раны, реально потерянные после поглощения; не больше 10 между началами Ходов носителя — от рядовых суммарно и от каждого значимого отдельно (ключ — атакующий). «Значимый» — флаг актора notableCharacter: ГМ ставит его пунктом «★ Значимый персонаж (Взор Богов)» в «Настройках листа» атакующего. Лишнее игнорируется «как отражённое дефлектором»; игнор щитов и Освящённое оружие Талант обходят. Окно сбрасывается в начале Хода носителя. НЕ покрыто: вне боя окна нет — Талант не действует; урон мимо карточки урона (Горение, Кровотечение, яды, Выжигание Души) лимита не касается; урон без источника и Орды идут как от рядового; пункт «Значимый персонаж» есть у листов Персонажа, Демона, Принца Демона и Миньона (у Орды и Техники меню нет).",
    source: "Eye of the Gods / Взор Богов",
    reader: "module/combat/eye-of-the-gods.mjs (applyEyeOfTheGods, resetEyeOfTheGodsWindow); module/combat/damage.mjs (после Настоящей Выдержки); module/hooks.mjs (updateCombat); module/sheets/actor-sheet.mjs (_notableEntries); module/rules/resilience-talents.mjs (eyeOfTheGodsCap, eyeOfTheGodsBucket)"
  },
  "resilience.core.finalPush": {
    label: "Реализовано (сверка главы 3; способ «отложить» — допущение владельца 18.10.2026): у носителя в блоке Критического Эффекта на карточке урона кнопка «Последний Рывок (T+0)». Успех: кнопки-эффекты карточки (пилюли Состояний, урон в Характеристики, «Выронить», «Констатировать смерть», тест «смерть от шока») гаснут, а их описания кладутся флагом на носителя; в конце ЕГО Хода (hooks.mjs, updateCombat) в чат падает напоминание с теми же живыми кнопками и общей «Применить отложенные эффекты» (она применяет пилюли, урон в Характеристики и «Выронить»; смерть и тест на смерть остаются отдельными кнопками — их нажимают осознанно). Провал: эффекты применяются как обычно, повторить с той же карточки нельзя. Конец боя выкладывает ещё не показанное напоминание; вне боя оно выкладывается сразу. Раз на карточку (флаги сообщения), гашение переживает перерисовку. НЕ покрыто: сами эффекты не «висят» в системе отложенными — отложены только кнопки их применения (урон Ранами уже списан и откладываться не может); смерть по накопленным Критическим Ранам (порог Ран) Рывком не откладывается; кнопки замен смерти (Поцелуй Мимика, Опарыш) Рывком не гасятся и не откладываются; если в одной карточке два блока Критического Эффекта (остаток Разъедающего и т. п.), отметки Таланта общие на карточку и гасят оба блока. Неудачная попытка помнится только на том клиенте, где нажата (флаг сообщения перерисовал бы карточку и включил бы нажатые пилюли).",
    source: "Final Push / Последний Рывок",
    reader: "module/combat/crit-talents.mjs (critTalentsHtml, dimCritEffects, collectCritEffects, applyCritTalentState); module/combat/crit-talents-actions.mjs (useFinalPush, finalPushTurnEnd, finalPushCombatEnd, applyDeferredEffects); module/combat/damage.mjs; module/combat/secondary-crit.mjs; module/hooks.mjs (.wh-final-push-btn, updateCombat, deleteCombat); module/combat/resilience-test.mjs"
  },
  "resilience.core.hardenedSoul": {
    label: "Реализовано (сверка главы 3): (1) поглощение урона от варп-оружия +½ I.b (окр.▲) — строка «Укреплённая Душа +N» в карточке урона; (2) проиграв тест против Выжигания Души, носитель теряет ½ I.b (окр.▲) кубиков урона, но не меньше одного (I — Интеллект). НЕ покрыто: варп-урон мимо карточки урона и Выжигание Души мимо этого броска.",
    source: "Hardened Soul / Укреплённая Душа",
    reader: "module/combat/damage.mjs (hardenedSoulBonus, ветка warpSoak); module/hooks.mjs::_executeSoulBurn; module/rules/resilience-talents.mjs::hardenedSoulSoakBonus; module/rules/resilience-talents.mjs::hardenedSoulDice"
  },
  "resilience.core.hardy": {
    label: "В отношении лечения персонаж всегда считается легко раненным.",
    source: "Hardy / Крепкий",
    reader: "module/rules/healing-clock.mjs::healLevel (ключ уровня ранения для лечения всегда light, в т.ч. при критических Ранах) → combat/healing-clock.mjs (часы Календаря) и sheets/tabs/healing.mjs (кнопка Лечения: Первая Помощь, Отдых, Мед. уход). Уровень на листе и регенерация Огрина не затронуты"
  },
  "resilience.core.headGuard": {
    label: "Реализовано (сверка главы 3): когда носитель получает попадание в «Голову» (не «Глаз (Голова)» и не «Сочленение / Шея»), до расчёта поглощения открывается окно: в правую руку, в левую или не переносить; перенесённое попадание считается как удар в руку (AP, укрытие, таблица Крит. Эффекта), в карточке урона есть пометка. Раз в Раунд (apps/game-session.mjs); отказ Раунд не тратит; щит бросается после переноса и Поглощения (стр. 240), так что перенос тратится и на попадание, которое потом погасит щит. НЕ покрыто: вне боя Раундов нет — окно предлагается на каждое попадание в голову; потерянную или бесполезную руку система не проверяет.",
    source: "Head Guard / Прикрытие Головы",
    reader: "module/combat/head-guard.mjs (headGuardOffer); module/combat/damage.mjs (applyDamageToActor, до расчёта поглощения); module/rules/resilience-talents.mjs (headGuardApplies)"
  },
  "resilience.core.hellishResilience": {
    label: "Реализовано (сверка главы 3): после поглощения и перед списанием Ран у носителя с Очком Бесчестия открывается вопрос; согласие списывает Очко (временный запас первым), режет непоглощённый урон этого попадания на Cor.b и кладёт ActiveEffect «Адская Живучесть» (system.incomingDamageReduction +Cor.b) на следующие попадания — он снимается в конце ЕГО следующего Хода (урон в чужой Ход — в конце ближайшего своего, в свой — в конце следующего за ним); срок — счётчик концов Хода на эффекте, а не Duration ядра (её «конец Хода» привязан к Ходу, шедшему при создании); конец боя снимает эффект. НЕ покрыто: вне боя Ходов нет — бонус только на это попадание; урон мимо карточки урона (Горение, Кровотечение, яды) вопроса не вызывает.",
    source: "Hellish Resilience / Адская Живучесть",
    reader: "module/combat/hellish-resilience.mjs (hellishResilienceOffer, hellishResilienceTurnEnd, clearHellishResilience); module/combat/damage.mjs; module/hooks.mjs (updateCombat, deleteCombat); module/rules/resilience-talents.mjs (hellishResilienceBonus, hellishResilienceNet, hellishResilienceTurnEnds)"
  },
  "resilience.core.hunkerDown": {
    label: "Реализовано (сверка главы 3): кнопка «Залегание» на вкладке БОЙ — 1 ОД, только в укрытии (AP укрытия на листе > 0 либо токен в зоне Укрытия); метка до начала следующего Хода (turn-flags). Конвейер урона: отмеченные на листе («☑ — прикрыта») части тела получают AP укрытия ×2, неотмеченные при наличии отметок («выглядывающие») — обычное AP укрытия вместо 0, при отсутствии отметок ×2 на всём теле; множитель Взрывного — поверх, износ укрытия снимает 1 AP с исходного числа. Смысл отметок — как на листе: галочка значит «часть прикрыта». НЕ покрыто: вне боя ОД не тратится, а метка гаснет только на Ходе в бою; «в укрытии» читается по числу и зоне под токеном, не по линии огня.",
    source: "Hunker Down / Залегание",
    reader: "module/combat/hunker-down.mjs (applyHunkerDown); module/combat/damage.mjs (hunker, coverApForLocation); module/rules/cover-locations.mjs (coverApForLocation); module/rules/turn-flags.mjs (hunkerDown); module/sheets/tabs/combat.mjs"
  },
  "resilience.core.ironJaw": {
    label: "Реализовано (сверка главы 3, решение владельца 18.10.2026): когда на носителя РЕАЛЬНО накладывается Оглушение, открывается вопрос «Пройти тест T+0?»; согласие бросает тест (карточка в чат, модификаторы реестра правил учтены), успех — Оглушение не накладывается. Единая точка — combat/status-resist.mjs (statusApplyFields: берёт патч у conditionApplyFields, значит иммунитет вопроса не вызывает; от рекурсии стережёт «актор:Состояние»). Подключено: приём «Оглушить» (damage.mjs), Критический Эффект (пилюли, crit-effect-parser.mjs), свойства оружия («Оглушающее», «Шокирующее» и др.: вопрос только если цель провалила свой тест сопротивления, hooks.mjs), Грозный Вопль (dread-wail.mjs), Состояния от психосил/предметов при провале сопротивления (on-target-fail.mjs). НЕ подключено: ручное наложение (диалог «Добавить», токен-HUD, драг состояния с карточки ритуала), Благословенные Припадки (расплата Мутации), препараты и тики — это не «получает эффект» от другого. Окно открывается на клиенте того, кто применяет эффект, а не владельца носителя. Тест получает +10 от Сопротивления (Stun). Вопрос появляется и когда новое Оглушение короче уже идущего (патч ничего не меняет).",
    source: "Iron Jaw / Стальная Челюсть",
    reader: "module/combat/status-resist.mjs (offerStatusResist, statusApplyFields); module/combat/resilience-test.mjs; module/rules/resilience-talents.mjs (STATUS_RESIST, statusResistFor); module/combat/damage.mjs; module/combat/crit-effect-parser.mjs (applyCritEffectPill); module/hooks.mjs (_applyWeaponPropEffect); module/combat/dread-wail.mjs; module/rules/on-target-fail.mjs"
  },
  "resilience.core.mentalFortitude": {
    label: "Реализовано (сверка главы 3): запись «Усталость» Конструктора (порог = W.b) — пока Усталость не выше W.b, штрафа −10 нет ни в тестах, ни в окне атаки; обморок при Усталости T.b+2×W.b вместо T.b+W.b — порог пересчитан в расчёте актора, на вкладке Состояний (таймер пробуждения, порог «ниже после пробуждения») и на листе. Единое число — fatigueFaintThreshold.",
    source: "Mental Fortitude / Ментальная Стойкость",
    reader: "module/rules/resilience-talents.mjs::fatigueFaintThreshold; module/rules/fatigue-grace.mjs::fatigueGraceForActor; module/rules/character.mjs (fatigue.max); module/sheets/tabs/conditions.mjs (fatigueThreshold); module/sheets/character-context.mjs (fatigueThreshold)"
  },
  "resilience.core.neverDie": {
    label: "Реализовано (сверка главы 3): у носителя в блоке Критического Эффекта кнопка «Не Умирать (−1 Очко Бесчестия)»; клик тратит Очко (временный запас первым, Пустота Парии запрещает; запись пула — как у Адской Живучести) и гасит ВСЕ кнопки-эффекты карточки: пилюли Состояний, урон в Характеристики, «Выронить», «Констатировать смерть», тест «смерть от шока». Урон остаётся — Раны уже списаны. Раз на карточку, гашение переживает перерисовку (флаг сообщения); совместимо со Сладким Страданием. НЕ покрыто: смерть по накопленным Критическим Ранам (порог Ран) и кнопки других Даров на карточке (Поцелуй Мимика, Опарыш, Пожиратель Боли) Талантом не гасятся; при двух блоках Критического Эффекта в одной карточке отметка общая и гасит оба.",
    source: "Never Die / Не Умирать",
    reader: "module/combat/crit-talents.mjs (critTalentsHtml, dimCritEffects, applyCritTalentState); module/combat/crit-talents-actions.mjs (useNeverDie); module/combat/damage.mjs; module/combat/secondary-crit.mjs; module/hooks.mjs (.wh-never-die-btn)"
  },
  "resilience.core.painIsAnIllusion": {
    label: "Реализовано (сверка главы 3): у носителя в блоке Критического Эффекта кнопка «Боль — Лишь Иллюзия (W+0)»; успех — уровень эффекта (отрицательные Раны) падает на число Успехов, минимум 1; строка критической таблицы пересчитывается (getCriticalEffect), новый эффект выкладывается отдельной карточкой с живыми кнопками (пилюли, урон в Характеристики, «Выронить», смерть, тест «смерть от шока»), исходные кнопки гаснут. Провал — эффект остаётся; раз на карточку (флаги сообщения). НЕ покрыто: на карточке нового эффекта кнопки Талантов не повторяются (Талант применяется к эффекту один раз); у Изгнанного из Смерти на ослабленной карточке кнопки смерти убраны без учёта исключения варп-оружия; при двух блоках Критического Эффекта в одной карточке отметка общая; место попадания берётся после переносов (Прикрытие Головы), вид урона — как у исходной карточки.",
    source: "Pain Is an Illusion / Боль – Лишь Иллюзия",
    reader: "module/combat/crit-talents-actions.mjs (usePainIllusion); module/combat/crit-talents.mjs (critTalentsHtml); module/rules/resilience-talents.mjs (painIllusionLevel); module/combat/damage.mjs; module/combat/secondary-crit.mjs; module/hooks.mjs (.wh-pain-illusion-btn); module/combat/resilience-test.mjs"
  },
  "resilience.core.resistance": {
    label: "Реализовано частично (сверка главы 3): +10 к Порогу автоматически на тесты своей специализации — Fear (тест Страха, тег fearTest отдельно от прочих тестов Морали), Poison (сопротивление яду Toxic), Psychic Powers (сопротивление психосиле и встречный тест против Выжигания Души), Stun (сопротивление Оглушению свойств оружия: Concussive и др.). Специализации читаются из поля Таланта через запятую и из скобок в имени; полный перечень в поле (не выбрано) бонуса не даёт. Cold/Heat — тест Жары/Холода Окружения, Disease — тест заражения (кнопка «Заражение» на болезни). НЕ покрыто: Blindness, Deafness — таких тестов сопротивления в системе нет (честная заглушка).",
    source: "Resistance / Сопротивление",
    reader: "module/rules/resilience-talents.mjs::resistanceBonus; module/rules/resilience-talents.mjs::resilienceTalentRules; module/combat/fear.mjs (fearTest); module/hooks.mjs (poisonTest, stunTest, psychicThreat); module/combat/temperature-hazard.mjs (coldTest/heatTest — Cold и Heat, 3-edc4 п.7)"
  },
  "resilience.core.snakeEater": {
    label: "Реализовано (сверка главы 3): урон Токсичного (Toxic) в Раны вдвое меньше (окр.▲); у препаратов категории «Яд» вдвое меньше урон Ранами и срок действия; бросок «Кубы пост-эффекта» любого препарата вдвое меньше (окр.▲) — «стимуляторами» прочитаны все препараты [допущение]. НЕ покрыто: у Отравления срока в системе нет (Состояние стоит, пока не снимут); урон в характеристику от пост-эффекта не режется; в паках поле «Кубы пост-эффекта» пока не заполнено.",
    source: "Snake Eater / Пожиратель Змей",
    reader: "module/hooks.mjs (snakeEaterHalve, Toxic); module/sheets/tabs/drugs.mjs::applyDrug; module/sheets/tabs/drugs.mjs::triggerAfterEffect; module/sheets/tabs/drugs.mjs::applyEffectExtras; module/rules/resilience-talents.mjs::snakeEaterHalve"
  },
  "resilience.core.soundConstitution": {
    label: "Реализовано (сверка главы 3): каждая копия Таланта прибавляет +1 к максимуму Ран актора, пока число копий не дошло до потолка T.b (+2 для не-Космодесантника — раса «Космодесантник» или Черта Astartes); прибавка видна в строке «с учётом Черт» блока РАНЫ. Текущие Раны сами не растут — недостающую Рану добавляет лечение. Цену в опыте и запрет лишних копий при покупке система не проверяет (лишние копии просто не считаются).",
    source: "Sound Constitution / Крепкое Телосложение",
    reader: "module/rules/resilience-talents.mjs::soundConstitutionWoundsMods; module/rules/character.mjs (woundsMods)"
  },
  "resilience.core.stonewall": {
    label: "Реализовано частично (сверка главы 3, решение владельца 18.10.2026): когда носителя РЕАЛЬНО сбивают с ног (Состояние «Повален» накладывается, иммунитета нет, он ещё стоит), открывается вопрос «Пройти тест S+0?»; успех — Состояние не накладывается. На 5+ Успехов против РУКОПАШНОГО приёма носитель может ответно сбить нападающего (диалог «Сбить / Просто устоять»; сам носитель в обоих случаях остаётся на ногах — «вместо игнора» прочитано как «вместо простого игнора» [допущение]; ответный сбив сам не вызывает ответного сбива). Единая точка — combat/status-resist.mjs. Подключено: Повалить (knockdown.mjs), Напролом при 5+ Успехов (bulldoze.mjs), Пересилить → «Повалить» (grapple.mjs) — все три с ответным сбивом; Критический Эффект «сбит с ног» (crit-effect-parser.mjs), свойства оружия «Сбивание с ног», «Вибро» (S-тест при 5+ Провалах) и «Грав» (hooks.mjs; ответного сбива нет — нападающий и рукопашность карточке свойства не известны), падение из седла (mount.mjs), падение при провале сопротивления психосиле/предмету (on-target-fail.mjs). НЕ подключено: добровольное падение (Лечь, Залечь, «Падай и Перекатывайся»), падение с высоты, самотравма броска без опоры, грань Галлюциногенного «падает на землю», ручное наложение. Окно открывается на клиенте того, кто применяет эффект: игрок, валящий NPC со Стеной, сам решает за него, проходить ли S+0 (так же, как у остальных вопросов Талантов Стойкости). НЕ автоматизировано: «насильно перемещают» — в системе нет принудительного сдвига токена цели (фишки двигают руками), поэтому и теста на него нет; сдвиг при 5+ Успехов нападающего тоже.",
    source: "Stonewall / Стена",
    reader: "module/combat/status-resist.mjs (offerStatusResist, statusApplyFields); module/combat/resilience-test.mjs; module/rules/resilience-talents.mjs (STATUS_RESIST, stonewallKnockBack); module/combat/knockdown.mjs; module/combat/bulldoze.mjs; module/combat/grapple.mjs (_resolveOverpowerSuccess); module/combat/crit-effect-parser.mjs (applyCritEffectPill); module/hooks.mjs (_applyWeaponPropEffect); module/combat/mount.mjs (applyFall); module/rules/on-target-fail.mjs"
  },
  "resilience.core.thumper": {
    label: "Реализовано частично (сверка главы 3): Преимущество на тесты T — kind:\"reroll\" (wdbc-u0by), радиокнопка в ЛЮБОМ тесте T — условие «именно против Оглушения ударной волной (граната, X Dmg)» не проверяется программно, игрок отмечает сам. НЕ автоматизировано: «штрафы от инфразвука вдвое меньше» и «−20 к штрафу на расслышать слова сквозь шум» — в системе нет ни инфразвука, ни шумового штрафа к тестам слуха как подсистемы.",
    source: "Thumper / Громыхатель",
    reader: "module/rules/item-rules.mjs (kind:\"reroll\" → опциональный переброс в диалоге теста)"
  },
  "resilience.core.tireless": {
    label: "Реализовано (сверка главы 3, решение владельца 18.10.2026): штраф Усталости −10 не действует на тесты по характеристикам WS, BS, S, T, A и на атаки (в окне атаки галочка «Усталость» не ставится); остаётся на I, P, W, F, в т.ч. на психосилы. Книга говорит о действиях «не типа Ментальное», типа у тестов в системе нет — граница проведена по характеристике теста [допущение владельца].",
    source: "Tireless / Неутомимый",
    reader: "module/rules/situational.mjs::fatiguePenalty; module/rules/situational.mjs::attackFatigueApplies; module/rules/resilience-talents.mjs::tirelessExempt; module/sheets/attack-dialog.mjs (hasFatigue)"
  },
  "resilience.core.trueGrit": {
    label: "Реализовано (сверка главы 3, решение владельца 18.10.2026): пока Раны ниже 0 (есть Критические Раны), непоглощённый урон в карточке урона уменьшается на T.b, но не ниже 1; попадание, пересекающее 0, тоже режется, однако Раны всё равно опускаются минимум до −1. НЕ покрыто: урон мимо карточки урона (Горение, Кровотечение, тики ядов, Токсичное — applyWoundLoss напрямую) не режется.",
    source: "True Grit / Настоящая Выдержка",
    reader: "module/combat/damage.mjs (trueGritReduced); module/rules/resilience-talents.mjs::trueGritDamage"
  },
  // ── Псайкана
  "psyker.core.aegisOfWill": {
    label: "При психосилах, действующих на площадь (аура, психический взрыв, дыхание), псайкер может исключить до ½PR (окр.▲) целей из воздействия.",
    source: "Aegis of Will / Эгида Воли", reader: "module/rules/aegis-of-will.mjs (aegisApplies, aegisLimit), module/combat/aegis-of-will.mjs::offerAegisExclusion (окно исключения после шаблона), module/hooks.mjs (.wh-place-template-btn), module/sheets/tabs/psychic.mjs (кнопка шаблона Blast у психосилы)"
  },
  "psyker.core.alpha": {
    label: "Персонаж может продвигать свой бPR до 15 независимо от W.b и Cor.b. Существует в основном для персонажей не-Хаоситов.",
    source: "Alpha / Альфа", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Alpha / Альфа»): бPR на листе вводится без потолка по W.b и Cor.b — ограничения, которое снимает Талант, система не ставит; психосилы выше бPR лист спрашивает только подтверждением. Вручную: потолок 15 держит стол."
  },
  "psyker.core.blasphemousIncantation": {
    label: "Персонаж может использовать Путь Силы «Инкантация», а также увеличить время любого ритуала вдвое,",
    source: "Blasphemous Incantation / Богохульная Инкантация",
    reader: "module/apps/ritual-cast.mjs::castRitual — галочка «время ×2» в окне ритуала (sheets/ritual-cast-dialog.mjs) даёт Преимущество (rules/ritual-talents.mjs::blasphemousAdvantage, 591-r5). Путь Силы «Инкантация» — выбор силы при касте, отдельной механики нет."
  },
  "psyker.core.calmWinds": {
    label: "Используя Очко Бесчестия для Усмирения Варпа, псайкер может выбрать отменить второй бросок и вернуть потраченное Очко Бесчестия,",
    source: "Calm Winds / Штиль",
    reader: "module/combat/calm-warp.mjs::handleCalmWarpClick — после переброса запрос «отменить переброс и вернуть Очко» (rules/psyker-talents.mjs::hasCalmWinds)."
  },
  "psyker.core.channel": {
    label: "Манифестируя психосилу Путём Силы «Психофокус» после успешного теста психофокуса, она не вызывает Проявлений Силы,",
    source: "Channel / Пропускание",
    reader: "module/rules/psyker-talents.mjs::channelOutcome; module/sheets/tabs/psychic.mjs — executePsychotest: строка в карточке манифестации «Психофокус удался: Проявлений Силы нет», когда Феномена нет (подсистемы Проявлений нет — решение владельца 26.10.2026)."
  },
  "psyker.core.childOfTheWarp": {
    label: "Персонаж получает +1 PR при Усиленной манифестации, но его постоянно окружает незначительный постоянный феномен (определяется ГМом при взяти…",
    source: "Child of the Warp / Дитя Варпа",
    reader: "module/rules/psyker.mjs — manifestEprFlags, CHILD_OF_THE_WARP_PUSH_BONUS; module/sheets/tabs/psychic.mjs — executePsychotest и окно манифестации (+1 эPR в Усиленном режиме). Постоянный малый феномен определяет ГМ — стол."
  },
  "psyker.core.corpusConversion": {
    label: "Псайкер может использовать Путь Силы «Телесная Конверсия».",
    source: "Corpus Conversion / Телесная Конверсия", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Corpus Conversion / Телесная Конверсия»): module/constants/psyker.mjs"
  },
  "psyker.core.dreamingOfMind": {
    label: "Талант позволяет поддерживать одну выбранную психосилу даже во сне или без сознания (или Оглушённым, если Оглушение прерывает поддержку).",
    source: "Dreaming of Mind / Сон Разума", reader: "module/combat/psychic-sustain.mjs::dropSustainOnSleep/dreamingKeepId (хук updateActor в module/hooks.mjs), chooseDreamingPower"
  },
  "psyker.core.fastWeaving": {
    label: "В начале боя сразу после бросков инициативы персонаж получает 2 полудействия, которые может потратить только на психосилы без типа «Атака».",
    source: "Fast Weaving / Быстрое Плетение",
    reader: "module/combat/psyker-pools.mjs::processFastWeavingCombatStart (пул 2 ОД в начале боя, хук combatStart в module/hooks.mjs); module/rules/psyker-talents.mjs::fastWeavingGate (только не «Атака», Врасплох обнуляет, свой Ход — пул сброшен, rules/turn-flags.mjs); module/combat/psyker-pools.mjs::manifestActionPlan, ::payManifestAction (манифестация в бою списывает ОД по полю действия силы; пул уменьшает это списание); module/sheets/tabs/psychic.mjs — галочка в окне манифестации."
  },
  "psyker.core.favouredByTheWarp": {
    label: "Персонаж бросает два кубика на Феномены (но не Прорывы) и может выбрать любой из них.",
    source: "Favoured by the Warp / Любимец Варпа",
    reader: "module/sheets/tabs/psychic.mjs — executePsychotest: два броска Феномена, берётся меньший (rules/psyker-talents.mjs::hasFavouredByTheWarp); module/combat/calm-warp.mjs::handleCalmWarpClick — те же два кубика при Усмирении Варпа (переброс Феномена)."
  },
  "psyker.core.fluidWeave": {
    label: "Персонаж получает I.b очков Текучего Плетения. Раз в Ход за свободное действие он может развеять одну из своих психосил Вливаний/Призывов/Пс…",
    source: "Fluid Weave / Текучее Плетение",
    reader: "module/combat/psyker-pools.mjs::weaveFluid (кнопка «Переплести» у поддерживаемого Вливания/Призыва/Клинка: поддержание снимается (combat/psychic-sustain.mjs::sustainOffPatch) и заводится заново с теми же эPR, Успехами и целью без психотеста, 1 очко, раз в Ход), ::restoreFluidWeavePoint (полное действие концентрации); module/rules/psyker-talents.mjs::fluidWeaveGate, fluidWeaveMax (пул I.b, лежит на самом Таланте); вкладка МИСТИКА — module/sheets/tabs/psychic.mjs. Новая цель/другие эффекты — вручную."
  },
  "psyker.core.innumerations": {
    label: "Когда манифестация вызывает Феномен, сразу после психотеста, но до бросков на Феномен и эффекты, псайкер может уменьшить эPR силы на 1,",
    source: "Innumerations / Исчисления",
    reader: "module/rules/psyker-talents.mjs::innumerationsMod; module/sheets/tabs/psychic.mjs — executePsychotest (запрос после психотеста, до броска Феномена)."
  },
  "psyker.core.meditation": {
    label: "За 5 минут медитации персонаж получает +30 на тест Пси-чутья или использует Путь Силы «Медитация».",
    source: "Meditation / Медитация", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Meditation / Медитация»): галочка «+30» в окне Психочутья; Путь Силы «Медитация» — в окне психотеста; на листе Таланта кнопки «10 мин: −1 Усталости» и «20 мин: −1 урона Характеристики» (выбор Характеристики). Время считает сто…"
  },
  "psyker.core.psyRating": {
    label: "Можно брать множество раз; за каждое взятие +1 PR. Максимум PR = W.b + Cor.b (не-Хаоситы — только до W.b).",
    source: "Psy Rating / Пси-Рейтинг",
    reader: "module/rules/psyker.mjs::psyRatingFromTalents (сумма +1 за каждую копию, по имени Таланта) + module/rules/character/final-pools.mjs::prepareFinalPools (замещает system.psyker.rating). Потолок W.b(+Cor.b) — НЕ enforcement, подсказка стола, как у прочих повторяемых Талантов."
  },
  "psyker.core.psychicLocus": {
    label: "Изучая потоки Варпа 8 часов, персонаж проходит Psyniscience+0 и при Успехе запоминает местность (запишите Успехи). Не дальше P.",
    source: "Psychic Locus / Психический Локус", reader: "module/rules/psychic-locus.mjs — кнопка изучения места и галочка в окне манифестации (Феномен −Успехи×5)"
  },
  "psyker.core.psychicPrecision": {
    label: "При манифестации стрелковых психосил псайкер может уменьшить эPR силы на 2, чтобы выбрать часть тела попадания,",
    source: "Psychic Precision / Психическая Точность",
    reader: "module/rules/psyker-talents.mjs::precisionCost, isPsychicShooting; module/sheets/tabs/psychic.mjs — выбор в окне манифестации и место попадания на кнопках урона."
  },
  "psyker.core.psychicResurgence": {
    label: "Персонаж может потратить Очко Бесчестия, чтобы до начала своего следующего Хода игнорировать штрафы к тPR от поддержания психосил.",
    source: "Psychic Resurgence / Психическое Возрождение",
    reader: "module/rules/psyker-talents.mjs::manifestPrCeiling, RESURGENCE_FLAG; module/sheets/tabs/psychic.mjs — executePsychotest (Очко Бесчестия, метка psychicResurgenceActive); module/rules/turn-flags.mjs — снятие метки в начале Хода."
  },
  "psyker.core.psychicSpite": {
    label: "Манифестируя психосилу на Ненавистном враге, псайкер получает +2 к эPR в расчёте психотеста, или дальности,",
    source: "Psychic Spite / Психическая Злоба",
    reader: "module/rules/psyker-talents.mjs::psychicSpiteApplies (цель — Ненавистный враг, hatredTargetsOf); module/sheets/tabs/psychic.mjs — выбор «+2 эPR в психотесте/дальности/Dmg и Pen» в окне и в executePsychotest."
  },
  "psyker.core.psychicVampire": {
    label: "Раз в Раунд, убивая обладающее душой существо (но не изгоняя демона) психосилой или психосиловым оружием,",
    source: "Psychic Vampire / Психический Вампир",
    reader: "module/rules/psychic-vampire.mjs::vampireOffered, vampireDrug; module/combat/psychic-vampire.mjs::vampireSection (кнопка на карточке урона в module/combat/damage.mjs, когда психическая атака вывела цель из строя), ::handleVampireClick (вопрос «есть ли душа», раз в Раунд, W+0, 1d5 Ран или вся Усталость; доза «наркотика» — module/sheets/tabs/drugs.mjs::weeklyDoseCheck, флаг актора drugWithdrawal: Зависимость 6 | W+0 | 6 дней). Расстройство «Агрессия» тяжести 2 выдаётся само сразу при возникновении зависимости и держится до её срыва (новая доза не снимает): настройка penaltyDisorder в rules/psychic-vampire.mjs::VAMPIRE_ADDICTION, rules/drug-withdrawal.mjs::withdrawalDisorders, module/combat/drug-withdrawal.mjs::syncWithdrawalDisorders (возникновение зависимости, часы Календаря, срыв); если у персонажа уже есть своя «Агрессия» — её тяжесть поднимается на 2 (исходная запоминается во флаге withdrawalBoost) и возвращается при срыве; своё расстройство не дублируется и не удаляется."
  },
  "psyker.core.restraint": {
    label: "Персонаж может рассчитывать свой эPR для манифестации в безопасном режиме как тPR−3 вместо ½тPR как обычно.",
    source: "Restraint / Сдержанность",
    reader: "module/rules/psyker.mjs — manifestEprFlags, safeModeEpr; module/sheets/tabs/psychic.mjs — executePsychotest и окно манифестации (эPR Безопасного режима = max(½ mPR, mPR−3))"
  },
  "psyker.core.sacrifice": {
    label: "Псайкер может использовать Путь Силы «Жертва».",
    source: "Sacrifice / Жертва", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Sacrifice / Жертва»): module/combat/sacrifice.mjs; module/rules/sacrifice.mjs"
  },
  "psyker.core.signaturePowers": {
    label: "Персонаж выбирает до I.b известных психосил. Раз в Раунд он может потратить Очко Бесчестия для любого теста,",
    source: "Signature Powers / Ключевые Силы",
    reader: "module/rules/psyker-talents.mjs::isSignaturePower, signatureToggle (до I.b сил, звёздочка в таблице психосил, список на Таланте); module/combat/psyker-pools.mjs::signatureFreeHtml, ::handleSignatureFreeClick, ::claimSignatureFree; module/combat/calm-warp.mjs::handleCalmWarpClick — module/combat/psyker-pools.mjs::handlePsyRerollClick (переброс психотеста с карточки: параметры броска лежат во флаге psyManifest); на карточке СВОЕЙ манифестации ключевой силы раз в Раунд бесплатное Очко: переброс психотеста (прочие — за 1 Очко Бесчестия), Усмирение Варпа на Феномен/Прорыв и кнопка «Успех» (+1 к Успехам силы); при переброске Порча Варп-Шока, начисленная прежней карточкой (psyManifest.warpShock), снимается — module/combat/psyker-pools.mjs::returnWarpShock, и новый результат начисляет заново (решение владельца 27.10.2026); сопротивление чужой силе — не делается (решение владельца 26.10.2026)."
  },
  "psyker.core.techniqueFocus": {
    label: "Псайкер получает +10 на манифестацию выбранной психосилы и −10 на все вызванные ею Феномены.",
    source: "Technique Focus / Фокус Техники",
    reader: "module/rules/psyker-talents.mjs::techniqueFocusFor (+10 к Порогу, −10 к Феноменам выбранной силы); module/sheets/tabs/psychic.mjs — executePsychotest и окно манифестации. Выбранная сила — поле «Специализация» Таланта или скобки в имени."
  },
  "psyker.core.unburdened": {
    label: "При манифестации выбранной психосилы персонаж игнорирует штраф к тPR от поддержания психосил,",
    source: "Unburdened / Необременённый",
    reader: "module/rules/psyker-talents.mjs::unburdenedApplies, manifestPrCeiling; module/sheets/tabs/psychic.mjs — потолок mPR в окне манифестации."
  },
  "psyker.core.warpConduit": {
    label: "Творя психосилу в Усиленном режиме, персонаж может потратить Очко Бесчестия, чтобы добавить +1d5 к эPR для расчёта окончательных эффектов (н…",
    source: "Warp Conduit / Проводник Варпа",
    reader: "module/rules/psyker-talents.mjs::hasWarpConduit, WARP_CONDUIT_FORMULA; module/sheets/tabs/psychic.mjs — галочка в окне, executePsychotest (Очко Бесчестия, +1d5 к эPR эффектов, +30 Феномену)."
  },
  "psyker.core.warpLock": {
    label: "Раз в час персонаж может игнорировать выпавший Феномен или Прорыв, но получает 1d5 непоглощаемого E Dmg в голову,",
    source: "Warp Lock / Варп-Замок",
    reader: "module/rules/warp-lock.mjs::warpLockGate (раз в час по game.time.worldTime, подавление — до W.b раз в час), WARP_LOCK_FLAG (метка «не псайкер», rules/turn-flags.mjs); module/combat/warp-lock.mjs — кнопка под Феноменом/Прорывом (sheets/tabs/psychic.mjs, combat/calm-warp.mjs), applyWarpLock (1d5 непоглощаемого E в голову, combat/psychic-sustain.mjs::dispelAllSustained), панель вкладки МИСТИКА (подавить потенциал, сброс часа, снять метку); блок манифестации и включения поддержания — sheets/tabs/psychic.mjs."
  },
  "psyker.core.warpSense": {
    label: "Персонаж может использовать Варп-Чутьё как свободное действие и применяет его пассивно без концентрации.",
    source: "Warp Sense / Варп-Чутьё", reader: "module/rules/psy-detect.mjs::hasWarpSense → module/combat/psy-detect.mjs::announcePsyDetection (шёпот с кнопкой «Пси-чутьё (Варп-Чутьё)» при чужой манифестации), ::warpSensePsySense (тест вне Хода), кнопка .wh-psy-warp-sense-btn (module/hooks.mjs)"
  },
  "psyker.core.warpWhisper": {
    label: "Персонаж может уменьшить эPR психосилы на X, чтобы наложить −10×X на тесты Пси-Чутья для её засекания.",
    source: "Warp Whisper / Варповый Шёпот",
    reader: "module/rules/psyker-talents.mjs::warpWhisperPenalty; module/sheets/tabs/psychic.mjs — выбор X в окне манифестации (−X эPR, −10×X на засекание в карточке)."
  },
  "psyker.core.woundInReality": {
    label: "Тратя как минимум 3 PR на поддержание психосил, персонаж может не тратить тPR на поддержание новых манифестаций (ограничиваясь изначальными…",
    source: "Wound In Reality / Рана в Реальности",
    reader: "module/rules/wound-in-reality.mjs::woundSustainSplit (бесплатные силы не снижают тPR — module/rules/character.mjs), ::woundFreeToggleGate (галочка до Cor.b сил, пока платного поддержания 3+ PR); module/combat/wound-in-reality.mjs::setWoundFree, ::syncWoundAura (радиус ауры — запись kind:\"aura\" Таланта, ключ «wound» формулы, apps/mechanics.mjs::syncAuraFlag + regions/auras.mjs клонирует Черту-метку packs-src/traits «Wound in Reality Aura»); числа ауры за каждую силу — источник правил woundAura (rules/sources.mjs: −5 Пси-чутьё, +10 Варп-Нестабильность), +10 Феномены — sheets/tabs/psychic.mjs::executePsychotest, Завеса +1 за каждые 3 силы — rules/wound-in-reality.mjs::woundAuraVeil через общий rules/veil-steps.mjs::veilStepsFor (Завеса сцены + аура): лист Демон-Принца (sheets/demon-prince-sheet.mjs::dpVeilSteps) и Призыв демона (apps/demon-summon.mjs — срок дестабилизации Рыцаря Бога по Завесе там, где стоит призывающий), тест Навигации (apps/veil.mjs::_rollNavigation — rules/veil-steps.mjs::navigationVeil) и требование ритуала «Завеса +N» (apps/ritual-cast.mjs::castRitual — rules/veil-steps.mjs::ritualVeilGate, поле veilMin предмета-ритуала)."
  },
  // ── Рукопашные
  "meleeCore.core.assassinStrike": {
    label: "Раз в Раунд после рукопашной атаки (успешной или нет) персонаж может пройти Acrobatics+0 и совершить Полудвижение как свободное действие,",
    source: "Assassin Strike / Удар Ассасина",
    reader: "module/combat/assassin-strike.mjs + кнопка в module/combat/attack-card.mjs (wdbc-qpcg)"
  },
  "meleeCore.core.bayonetCharge": {
    label: "Приём (База: любая; Оружие: штык). Персонаж делает базовую рукопашную атаку со штрафом −10.",
    source: "Bayonet Charge / Штыковая Атака",
    reader: "module/constants/combat.mjs (MELEE_MANEUVERS.bayonetCharge, requiresCapability) — Приём в окне рукопашной атаки; module/combat/attack.mjs (метка bayonetChargePending на попадании), module/combat/free-shot.mjs (bayonetShotButtonsHtml, кнопка свободного выстрела), module/rules/run-and-gun.mjs (замок оружия после Стрельбы на Бегу). строка «Дистанция в упор» +30 отмечена сама и не обнуляется контактом Баз (sheets/attack/mods.mjs, pointBlankForced); штраф «Стрельба в рукопашную» −20 для не-пистолета остаётся ручной галочкой; Приём опознаётся и по имени Таланта (sheets/attack/selection.mjs)"
  },
  "meleeCore.core.bladeBinding": {
    label: "Когда противник успешно парирует атаку персонажа, тот может пройти S+0 vs S+0 и при победе сцепить оружия. Ни персонаж,",
    source: "Blade Binding / Сцепление Клинков",
    reader: "module/rules/blade-binding.mjs (bladeBindingOffered, boundWeaponIds) — module/combat/blade-binding.mjs (встречный тест S+0 vs S+0, запись сцепления через ГМ-релей, «Разойтись»), module/combat/defense.mjs (кнопка на карточке Парирования не против щита; запрет парировать сцепленным), module/sheets/attack-dialog.mjs (запрет атаки сцепленным), module/hooks.mjs (.wh-blade-binding-btn); флаг bladeBindingOwner гаснет с Ходом цепляющего (rules/turn-flags.mjs)"
  },
  "meleeCore.core.blademaster": {
    label: "Раз в Раунд персонаж может перебросить любой неудачный тест на атаку клинковым рукопашным оружием.",
    source: "Blademaster / Мастер Клинка",
    reader: "module/rules/melee-talents.mjs::blademasterRerollOffered — module/hooks.mjs (пункт меню Очков на карточке атаки, раз в Раунд через markRoundCapabilityUsed, раз на карточку через runCardOnce attackRerolled). «Клинковое» = Меч/Нож (BLADE_CATEGORIES)"
  },
  "meleeCore.core.cleave": {
    label: "Если рукопашная атака нанесла цели 16+ непоглощённого урона и вывела её из строя, персонаж может за свободное действие атаковать базовой ата…",
    source: "Cleave / Разрубить",
    reader: "module/rules/melee-talents.mjs::cleaveTriggered — module/combat/cleave.mjs (кнопка), module/combat/damage.mjs (cleaveSection в карточке урона), module/hooks.mjs (.wh-cleave-btn; wp.cleaveChild → data-cleave-child), module/combat/attack.mjs"
  },
  "meleeCore.core.cripplingStrike": {
    label: "Когда рукопашная атака персонажа наносит Отрицательные Раны, она получает +2 к Dmg.",
    source: "Crippling Strike / Калечащий Удар", reader: "module/rules/gunner-talents.mjs::cripplingStrikeBonus — module/combat/attack.mjs (wp.negWoundsBonus), module/combat/damage.mjs (negativeWoundsBonus): +2 при Отрицательных Ранах, только в окне атаки (Захват, Быстрый Выхват, ответ на Парирование, Орды не видят)"
  },
  "meleeCore.core.crushingBlow": {
    label: "Персонаж добавляет +½WS.b (окр.▲) ко всему своему рукопашному урону.",
    source: "Crushing Blow / Крушащий Удар",
    reader: "module/rules/damage-talents.mjs::crushingBlowBonus — module/combat/attack.mjs (flatBonus, строка в карточке); пути со своей формулой — talentDamageBonus: Захват (module/combat/grapple.mjs — когти и укус), ответный удар по Парированию/Силовому полю (module/combat/unarmed-combat.mjs::strikeDamageFormula, wielder), атаки Орд с листа (module/sheets/horde-sheet.mjs). НЕ покрыто: попадание по себе при Критическом Промахе Кистеня/Кнута (module/combat/draw-action.mjs::resolveFlailMeleeFumble); отдельного урона у Быстрого Выхватывания нет — оно только отменяет цену ОД (module/combat/quick-draw.mjs)"
  },
  "meleeCore.core.disarm": {
    label: "Приём (База: Стандартная/Натиск/Осторожная Атака; Оружие: любое). Персонаж и цель проходят WS+0 vs WS+0. Заведён Состязанием MELEE_CONTESTS.disarm (wdbc-egll) — сам встречный тест бросается, +10 с кнутом/кистенём и что конкретно роняет/забирает цель на 5+ Успехов остаются на стол (тот же уровень автоматизации, что у Финта/Давления/Напролома). Талант в коде НЕ гейтит доступность кнопки — тот же принцип, что у остальных Состязаний (character-context.mjs)",
    source: "Disarm / Обезоружить", reader: "module/constants/combat.mjs MELEE_CONTESTS.disarm — module/combat/techniques.mjs::_showContestDialog"
  },
  "meleeCore.core.doubleTeam": {
    label: "Персонаж получает ещё +10 на попадание в ближнем бою за численное превосходство 2 к 1 или выше.",
    source: "Double Team / Гурьбой",
    reader: "module/sheets/attack/mods.mjs::situationalMods — строка «Числ. перевес: Гурьбой» +10 при 2+ врагах цели в контакте, поверх «2к1»/«3к1»; Мастер Боя цели гасит её"
  },
  "meleeCore.core.everythingAWeapon": {
    label: "Персонаж не получает штрафы на попадание за импровизированное оружие (в т.ч. стрелковое как рукопашное),",
    source: "Everything a Weapon / Всё – Оружие",
    reader: "module/combat/improvised-item.mjs useSwingItem() — снимает штраф −20 «Дубина» у обычных предметов. Стрелковое как рукопашное — module/combat/weapon-profiles.mjs::improvisedMeleeProfile (без штрафа) и everythingAWeaponStrips (combat/attack.mjs: Избирательная не в торс — без Primitive)."
  },
  "meleeCore.core.falseAdvance": {
    label: "Заканчивая Полудвижение или Полное движение в контакте с врагом, персонаж может провести против него один Финт или Давление за свободное дей…",
    source: "False Advance / Ложный Натиск",
    reader: "module/rules/melee-talents.mjs::falseAdvanceOffered — module/combat/movement-actions.mjs (falseAdvanceHtml: кнопки на карточках Полудвижения/Полного движения), module/hooks.mjs (.wh-false-advance-btn, раз на карточку через runCardOnce falseAdvanceUsed)"
  },
  "meleeCore.core.fleshRender": {
    label: "Персонаж получает +2 кубика на урон рукопашным оружием со свойством Tearing вместо обычного +1 и отбрасывает два наименьших.",
    source: "Flesh Render / Терзатель Плоти",
    reader: "module/rules/melee-talents.mjs::fleshRenderExtraDrop — module/combat/attack.mjs (wp.extraDropLowest, строка в карточке), module/combat/weapon-properties.mjs::applyDamageDiceMods. Не видят Захват (когти/укус), Быстрый Выхват, удар в ответ на Парирование, Орды"
  },
  "meleeCore.core.gatekeeper": {
    label: "Персонаж может совершить до WS.b свободных атак в Раунд вместо одной.",
    source: "Gatekeeper / Привратник", reader: "module/combat/free-attack.mjs::freeAttacksPerRound — до WS.b Свободных атак в Раунд (счётчик rules/cooldown.mjs)"
  },
  "meleeCore.core.grind": {
    label: "Проводя приём Пила против противника, которого держит в Борьбе, персонаж использует полный S.b для урона вместо половины как обычно.",
    source: "Grind / Перемолоть",
    reader: "module/rules/melee-talents.mjs::grindFullSb/holdsInGrapple — module/sheets/attack/selection.mjs (mDef.sbHalf приёма Пила снимается, когда цель в Борьбе у носителя; gripSbHalf в sheets/attack/dialog.mjs)"
  },
  "meleeCore.core.hamstring": {
    label: "Раз в Ход, когда Избирательная рукопашная атака персонажа в ногу наносит непоглощённый урон,",
    source: "Hamstring / Подрезать Сухожилья",
    reader: "module/rules/melee-talents.mjs::hamstringArmed/hamstringOffered — module/combat/attack.mjs (wp.hamstring → data-hamstring в attack-card.mjs), module/combat/damage.mjs (hamstringSection в карточке урона), module/combat/hamstring.mjs (встречный тест A+0 vs A+0, Повален, долг ОД на 5+), module/combat/gm-relay.mjs (op apDebt), module/hooks.mjs (.wh-hamstring-btn)"
  },
  "meleeCore.core.preciseBlow": {
    label: "Персонаж уменьшает штраф на рукопашные атаки за Избирательные атаки или Размер цели ниже 0 ещё на 10.",
    source: "Precise Blow / Выверенный Удар", reader: "module/rules/gunner-talents.mjs::selectiveAimReduction — module/sheets/attack-dialog.mjs (aimHtml); Размер цели: правило core.preciseBlowSize (module/rules/library/core.mjs)"
  },
  "meleeCore.core.raptor": {
    label: "Совершая Натиск в полёте, персонаж наносит +1d10 Dmg на 2+ Успехах на попадание и ещё +1d10 Dmg на 4+ Успехах.",
    source: "Raptor / Раптор",
    reader: "module/rules/melee-talents.mjs::raptorBonusDice — module/combat/attack.mjs (bonusDice, строка в карточке); высота — system.movement.altitude (IN_FLIGHT_ALTITUDES)"
  },
  "meleeCore.core.reaper": {
    label: "Совершая Натиск и убивая цель при непотраченных атаках, персонаж может продолжить движение до следующей цели и атаковать её,",
    source: "Reaper / Жнец",
    reader: "module/rules/melee-talents.mjs::reaperTriggered/reaperMeasure — module/combat/reaper-chain.mjs (offerReaperAfterKill: карточка с кнопкой, когда у цели констатирована смерть после рукопашного Натиска — module/sheets/tabs/body.mjs::setDeceased; markLastChargeHit из module/combat/damage.mjs; замер по токенам сцены; окно атаки techniqueOpts.reaperFollow — дополнительная Атака Таланта), module/hooks.mjs (.wh-reaper-btn), module/sheets/attack/dialog.mjs (freeMeleeFlags)"
  },
  "meleeCore.core.reverseStrike": {
    label: "Приём (База: Стандартная/Натиск/Осторожная Атака; Оружие: с профилем посоха, в двуручном хвате). Базовая атака +0 любым профилем,",
    source: "Reverse Strike / Обратный Удар",
    reader: "module/constants/combat.mjs (MELEE_MANEUVERS.reverseStrike, requiresCapability/requiresProfileLabel/requiresGrips) — module/rules/melee-talents.mjs::reverseStrikeSecondProfileIdx (оружие категории «Посох» без профилей — базовый профиль), module/sheets/attack/selection.mjs (computeManeuverOptions), module/sheets/attack/dialog.mjs (вторая атака профилем посоха, mainRollOpts), module/combat/attack.mjs (opts.reverseStrikeSecond → Concussive(0))"
  },
  "meleeCore.core.riposte": {
    label: "Вооружённый двумя оружиями и успешно парировав атаку, персонаж может тут же атаковать противника базовой атакой +0 другим оружием,",
    source: "Riposte / Рипост",
    reader: "module/rules/melee-talents.mjs::riposteWeapon — module/combat/defense.mjs (кнопка .wh-riposte-btn в карточке успешного Парирования), module/hooks.mjs (обработчик, раз в Раунд), module/sheets/attack-dialog.mjs + sheets/attack/selection.mjs (extraEvasionMod −20 Избеганиям цели)"
  },
  "meleeCore.core.savior": {
    label: "Оказываясь в базовом контакте с союзником и врагом одновременно, персонаж может потратить Реакцию и немедленно без траты действий провести п…",
    source: "Savior / Спаситель",
    reader: "module/combat/savior.mjs (saviorPick: замер контакта по токенам через combat/free-attack.mjs; triggerSavior: Реакция в pay → Давление MELEE_CONTESTS.press) — кнопка вкладки Боя (module/sheets/character-context.mjs saviorGate, module/sheets/tabs/combat.mjs, templates/actor/parts/tab-combat.hbs); rules/melee-talents.mjs hasMeleeTalent(savior)"
  },
  "meleeCore.core.showOff": {
    label: "Действие: Полудействие (Физическое, Рукопашное, Ментальное). В рукопашной персонаж проводит WS+0 vs WS+0 против до F.",
    source: "Show-Off / Рисовка",
    reader: "module/combat/show-off.mjs (triggerShowOff: цели по токенам в базовом контакте до F.b, один бросок WS vs WS, запрет Командования, свободные атаки на 5+ Успехов) — rules/show-off.mjs, rules/command-suppression.mjs; module/combat/command-state.mjs (commandNodesFor/expireCommandsAtTurnStart), кнопка вкладки Боя (module/sheets/character-context.mjs showOffGate, tabs/combat.mjs, tab-combat.hbs)"
  },
  "meleeCore.core.steadyFootwork": {
    label: "Персонаж не получает штрафов к тестам WS от Трудного ландшафта.",
    source: "Steady Footwork / Надёжная Стойка",
    reader: "module/sheets/attack/mods.mjs::situationalMods — строки «Трудный ландшафт» (−10) и «Очень трудный ландшафт» (−20) в окне рукопашной атаки обнуляются"
  },
  "meleeCore.core.stockGrip": {
    label: "Персонаж может использовать штыки в одноручном хвате; это даёт −10 на все тесты WS с ними, а не −5 как обычно.",
    source: "Stock Grip / Прикладный Хват",
    reader: "module/rules/melee-talents.mjs::stockGripActive — module/sheets/attack-dialog.mjs (хват «1р» штыка), module/apps/hud.mjs (пилюля хвата), module/sheets/attack/selection.mjs (WS −10 через gripEffects opts.secWs, constants/combat.mjs)"
  },
  "meleeCore.core.strangeTechnique": {
    label: "Персонаж получает дополнительную Реакцию, которую может потратить только на атаки вроде атак хвостом,",
    source: "Strange Technique / Странная Техника",
    reader: "module/rules/melee-talents.mjs::strangeReactionMax — module/combat/action-economy.mjs (пул system.reactions.strangeValue: effectiveStrangeReactionMax, resetActionEconomy, canSpendReaction/spendReaction strange:true), module/sheets/attack/dialog.mjs (Запрещённый Приём/хвост тратит странную Реакцию), module/hooks.mjs (.wh-reaction-knockdown-btn: бонусный «Повалить» крюком/посохом), строка пула и кнопка «−1» в templates/actor/parts/tab-combat.hbs (мехадендриты — вручную: автотраты Реакции у них в системе нет); module/migrations/strange-technique-effect.mjs"
  },
  "meleeCore.core.sureStrike": {
    label: "Персонаж уменьшает штраф на рукопашные атаки за Избирательные атаки или Размер цели ниже 0 на 10.",
    source: "Sure Strike / Верный Удар", reader: "module/rules/gunner-talents.mjs::selectiveAimReduction — module/sheets/attack-dialog.mjs (aimHtml); Размер цели: правило core.sureStrikeSize (module/rules/library/core.mjs)"
  },
  "meleeCore.core.takedown": {
    label: "Персонаж может совершать приём Оглушить с любым оружием и не-Избирательной атакой. При успешном Оглушении он может также сбить цель с ног. " +
      "Реализовано (23.10.2026): у носителя приём Оглушить не ограничен категориями оружия и окно не запирает прицел в Голову (можно целиться, как хочешь); при успешном Оглушении (Оглушение реально наложилось) в карточке урона появляется кнопка «Вырубание: сбить с ног» — цель получает «Повален» через общую точку наложения (иммунитет, Стена), раз на карточку. " +
      "Подпись приёма в окне атаки у носителя своя («Вырубание: любое оружие, прицел не обязателен», sheets/attack/selection.mjs). НЕ покрыто: Рукопашная Тренировка на категорию оружия для приёма по-прежнему нужна (книга Тренировки не снимает).",
    source: "Takedown / Вырубание",
    reader: "module/rules/takedown.mjs (stunUnrestricted, stunForcedAim); module/sheets/attack/selection.mjs (computeManeuverOptions); module/sheets/attack-dialog.mjs + module/sheets/attack/dialog.mjs (прицел не форсирован); module/combat/damage.mjs + module/combat/takedown.mjs (кнопка сбивания); module/hooks.mjs (.wh-takedown-btn)"
  },
  "meleeCore.core.tenacity": {
    label: "Совершив только одну одиночную рукопашную атаку в Ход, не нанёсшую урона (промах, Избегание, поглощение, щиты),",
    source: "Tenacity / Упорство",
    reader: "module/rules/melee-talents.mjs::tenacityOffered/tenacityAvailable — module/combat/attack.mjs (tenacityHtml на карточке атаки, attack-card.mjs), module/combat/tenacity.mjs (кнопка; markMeleeDamageDealt из combat/damage.mjs), module/sheets/attack/dialog.mjs (techniqueOpts.tenacityRepeat — повтор без ОД и Лимита Атак), module/hooks.mjs (.wh-tenacity-btn)"
  },
  "meleeCore.core.whirlwindOfDeath": {
    label: "Рукопашные атаки персонажа по Ордам наносят дополнительный урон в Магнитуду, равный ½WS.b (окр.▲).",
    source: "Whirlwind of Death / Ураган Смерти", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Whirlwind of Death / Ураган Смерти»): module/combat/horde-damage.mjs"
  },
  // ── Стрелок
  "rangedCore.core.aimFocus": {
    label: "РЕАЛИЗОВАНО (16.09.2026, wdbc-1rno.5): HUD-галочка «Фокус» рядом с кнопками Прицеливания — включена, клик по Полу-/Полному Прицеливанию тратит ещё 1 Реакцию и продлевает бонус на ВСЕ дальнобойные атаки до конца следующего Хода актора (или до нового объявления Прицеливания), вместо одной атаки. Рукопашные атаки не продлеваются — книга прямо говорит «все его стрелковые атаки».",
    source: "Aim Focus / Фокус на Прицеле",
    reader: "module/rules/aim-focus.mjs (hasAimFocus), module/combat/aiming-action.mjs (declareAim/toggleAimFocusPending/aimFocusToggleState), module/sheets/attack/dialog.mjs (aimFocusKeepsAiming — не сбрасывает system.aiming дальнобойной атакой), module/combat/action-economy.mjs (applyAimFocusTurnEnd — снятие в конце следующего Хода), module/hooks.mjs (вызов applyAimFocusTurnEnd на конце Хода актора)"
  },
  "rangedCore.core.appliedPhysics": {
    label: "Попадая из оружия со свойством Blast, после Избеганий персонаж может сместить шаблон взрыва на до ½ BS.b (окр.▲) м.",
    source: "Applied Physics / Прикладная Физика", reader: "module/rules/gunner-talents.mjs::appliedPhysicsShift — module/combat/attack.mjs (строка карточки со сдвигом шаблона)"
  },
  "rangedCore.core.bulgingBiceps": {
    label: "Персонаж не получает штрафов за стрельбу из тяжёлого оружия без Закрепления.",
    source: "Bulging Biceps / Бугрящиеся Мышцы",
    reader: "module/sheets/attack/mods.mjs (bulgingBicepsActive, situationalMods — снимает штраф «Тяжёлое оружие: без Закрепления»); Конструктор МЕХАНИКА таланта (packs-src/talents/Стрелок/Bulging_Biceps___Бугрящиеся_Мышцы)"
  },
  "rangedCore.core.cageFiring": {
    label: "Совершая Широкую Длинную Очередь по одиночной цели, персонаж может уменьшить эффективный RoF ещё на 3,",
    source: "Cage Firing / Огневая Клеть", reader: "module/rules/gunner-talents.mjs::cageFiringApplies — module/combat/attack.mjs (hitCountSys, wp.evadeCost), module/combat/defense.mjs (_performDodge: evadeCost), module/combat/mount.mjs (resolveMountedDodge: evadeCost), module/combat/evasion-pool.mjs (poolHitCost/performPoolSpend: evadeCost — цена из пула Избегания)"
  },
  "rangedCore.core.chamberIn": {
    label: "Держа винтовку/дл. винтовку двумя руками или пистолет со свободной рукой, персонаж раз в Ход свободным действием заряжает в это оружие один…",
    source: "Chamber In / Досылание", reader: "module/rules/gunner-talents.mjs::chamberInBlockReason — module/combat/reload.mjs (chamberInRound, предложение в _reloadWeapon)"
  },
  "rangedCore.core.commando": {
    label: "Персонаж считает винтовки со свойством Carbine пистолетами для всех механик, кроме стрельбы в рукопашной.",
    source: "Commando / Командо",
    reader: "РЕАЛИЗОВАНО ЧАСТИЧНО под ключом weapon.commandoCarbine (запись Конструктора на Таланте несёт его): module/sheets/attack-dialog.mjs — commandoGrip, карабину открыт Хват «1р». Остальные механики пистолета (по weaponClass === \"pistol\") карабину не переданы и отдельно не проверялись"
  },
  "rangedCore.core.controlledBurst": {
    label: "После Короткой или Длинной очереди (но не Широкой/Подавления) персонаж может уменьшить расчётный RoF оружия вплоть до половины (окр.▲),",
    source: "Controlled Burst / Контролируемая Очередь", reader: "module/rules/gunner-talents.mjs::controlledBurstRof — module/combat/attack.mjs (расход патронов очереди), module/sheets/attack/talent-toggles.mjs (галочка)"
  },
  "rangedCore.core.coveringFire": {
    label: "Совершая Выход из Боя, в конце движения персонаж может за свободное действие совершить короткую/длинную очередь из пистолета/винтовки (не дл…",
    source: "Covering Fire / Прикрывающий Огонь", reader: "module/combat/covering-fire.mjs::offerCoveringFire — module/combat/movement-actions.mjs (declareDisengage, declareCharge), module/sheets/attack/dialog.mjs (applyCoveringFireMarks), module/rules/gunner-talents.mjs"
  },
  "rangedCore.core.crackShot": {
    label: "Когда стрелковая атака персонажа наносит Отрицательные Раны, она получает +2 к Dmg.",
    source: "Crack Shot / Пробивной Удар", reader: "module/rules/gunner-talents.mjs::crackShotBonus — module/combat/attack.mjs (wp.negWoundsBonus), module/combat/damage.mjs (negativeWoundsBonus): +2 при Отрицательных Ранах"
  },
  "rangedCore.core.deadeyeShot": {
    label: "Персонаж уменьшает штраф на стрелковые атаки за Избирательные атаки или Размер цели ниже 0 на 10.",
    source: "Deadeye Shot / В Яблочко", reader: "module/rules/gunner-talents.mjs::selectiveAimReduction — module/sheets/attack-dialog.mjs (aimHtml); Размер цели: правило core.deadeyeSize (module/rules/library/core.mjs)"
  },
  "rangedCore.core.doubleGrip": {
    label: "Дубль-ключ той же способности, что weapon.doubleGripPistol (16.09.2026, wdbc-1rno.5) — второй capabilityKey для ОДНОГО И ТОГО ЖЕ Таланта Double Grip/Двойной Хват, появился при отдельной инвентаризации ветки «Стрелок» (rangedCore.core.*), не замечен как дубль ранее. Реально РЕАЛИЗОВАНО — см. weapon.doubleGripPistol: предмет-Талант несёт только тот ключ (capabilityKey:\"weapon.doubleGripPistol\" в packs-src/talents/Стрелок/Double_Grip), этот ключ не читается ни одним предметом и ни одним местом кода — пустой, но не потому что не реализовано, а потому что дублирует уже реализованное под другим именем.",
    source: "Double Grip / Двойной Хват",
    reader: "дубль weapon.doubleGripPistol — module/sheets/attack-dialog.mjs (doubleGripActive/doubleGripGrip)"
  },
  "rangedCore.core.doubleTap": {
    label: "Совершая любую не-Избирательную очередь, персонаж может нанести первое успешное попадание (после Избеганий) в торс, а второе — в голову,",
    source: "Double Tap / Двойной Выстрел", reader: "module/rules/gunner-talents.mjs::doubleTapActive — module/combat/attack.mjs (locForHit, doubleTapHits), module/sheets/attack-dialog.mjs (галочка #atk-double-tap)"
  },
  "rangedCore.core.dragoon": {
    label: "Персонаж уменьшает на 10 штраф на стрельбу из пистолетов, винтовок и дл. винтовок за нестабильную платформу.",
    source: "Dragoon / Драгун",
    reader: "module/rules/damage-talents.mjs::unstablePlatformPenalty — module/sheets/attack-dialog.mjs (поле «Штраф стрельбы с седла», только верховая езда; класс Пистолет/Ручное)"
  },
  "rangedCore.core.drawFire": {
    label: "Раз в Раунд, снимая пистолет с удобной разгрузки, персонаж может сразу за свободное действие совершить из него не-Избирательный одиночный вы…",
    source: "Draw Fire / Огонь с Вытягивания", reader: "module/combat/free-shot.mjs::drawFireOfferHtml — module/sheets/tabs/gear.mjs (equipItem), module/rules/gunner-talents.mjs::drawFireOffered, module/sheets/attack/dialog.mjs (freeShot: без ОД и без лимита Атак)"
  },
  "rangedCore.core.eyeOfVengeance": {
    label: "Персонаж может потратить 1 Очко Бесчестия, чтобы добавить Inf.b к Dmg и Pen одного стрелкового оружия до конца Хода.",
    source: "Eye of Vengeance / Око Мщения", reader: "module/rules/gunner-talents.mjs::eyeOfVengeanceBonus — module/combat/attack.mjs (eyeBonus в flatBonus и Pen), module/sheets/attack/talent-toggles.mjs (галочка)"
  },
  "rangedCore.core.fireThreat": {
    label: "Вооружённый стрелковым оружием (кроме дл. винтовки и тяжёлого), персонаж может проводить Давление, используя BS вместо WS,",
    source: "Fire Threat / Огневая Угроза", reader: "module/rules/gunner-talents.mjs::fireThreatWeapon — module/sheets/tabs/combat.mjs (Давление: BS по умолчанию), module/combat/feint-press.mjs (resolvePressSuccess: noFollow)"
  },
  "rangedCore.core.fullFire": {
    label: "Персонаж может потратить Реакцию, чтобы одновременно стрелять из: винтовки и её комби-подствольника;",
    source: "Full Fire / Полный Огонь",
    reader: "module/rules/full-fire.mjs (fullFireOptions: винтовка+комби-подствольник, ладонь+запястье, тяжёлое+Тандем; fullFireSecondThreshold) — module/sheets/attack-dialog.mjs (галочка «Полный Огонь», строка порога −10), module/sheets/attack/dialog.mjs (Реакция за второй выстрел, второй бросок по профилю/предмету)"
  },
  "rangedCore.core.hairTrigger": {
    label: "РЕАЛИЗОВАНО ЧАСТИЧНО (16.09.2026, wdbc-1rno.27/.37 — Караул спроектирован и реализован с нуля, wdbc-1rno.27): «Раз в Раунд при выстреле из Караула (до броска) персонаж проходит Awareness(P)+0 vs Awareness(P)+0; при победе действует первым независимо от Ag, и выстрел считается Незримым. Не работает с метательным, спреями и видимыми дозвуковыми снарядами». Автоматизировано: гейт «раз в Раунд», допустимость оружия (не метательное/не Распыление — «видимые дозвуковые снаряды» программно не отличить, честно оставлено столу), пометка «следующий выстрел — Незримый» (тот же примитив, что Hidden Threat) и «действует первым независимо от Ag» (принудительный исход simultaneousActionWinner, минуя сравнение характеристик). НЕ автоматизирован сам встречный тест Awareness vs Awareness — тот же уровень доверия столу, что у Blindside/Из Слепой Зоны: кнопка в карточке фиксирует уже подтверждённую победу, не катает её сама.",
    source: "Hair Trigger / Палец на Спуске",
    reader: "module/rules/hair-trigger.mjs (isHairTriggerUnseenPending/markHairTriggerUnseenPending/consumeHairTriggerUnseenPending/hairTriggerAllowedWeapon), module/combat/overwatch.mjs (offerOverwatchShot — кнопка встречного теста, resolveOverwatchHairTriggerClick), module/combat/attack.mjs (hairTriggerFlag → unseen)"
  },
  "rangedCore.core.hipShooting": {
    label: "Персонаж может провести Полное Движение и Одиночный Выстрел (не Избирательный) как одно полное действие (в любом порядке). Не с дл.",
    source: "Hip Shooting / Стрельба от Бедра", reader: "module/rules/gunner-talents.mjs::hipShootingWeapon — module/combat/movement-actions.mjs (declareFullMove, меню Движения), module/combat/free-shot.mjs (activateFreeShot), module/sheets/attack/dialog.mjs (freeShot)"
  },
  "rangedCore.core.marksman": {
    label: "Персонаж не получает штрафов к стрельбе за дальнюю и экстремальную дистанцию. Реализовано (wdbc-1rno.31): строки «Дальняя/Экстремальная дистанция» окна атаки у носителя стоят 0 с подписью «Снайпер».",
    source: "Marksman / Снайпер", reader: "module/rules/range-penalty-immunity.mjs — longRangeImmunityReason; module/sheets/attack/mods.mjs::situationalMods"
  },
  "rangedCore.core.masterDragoon": {
    label: "Персонаж игнорирует любые штрафы на стрельбу из пистолетов, винтовок и дл. винтовок за нестабильную платформу.",
    source: "Master Dragoon / Мастер-Драгун",
    reader: "module/rules/damage-talents.mjs::unstablePlatformPenalty — module/sheets/attack-dialog.mjs (поле «Штраф стрельбы с седла», только верховая езда; класс Пистолет/Ручное)"
  },
  "rangedCore.core.mightyShot": {
    label: "Персонаж добавляет +½BS.b (окр.▲) ко всему своему стрелковому урону, кроме урона по площади (Blast/Spray);",
    source: "Mighty Shot / Могучий Выстрел",
    reader: "module/rules/damage-talents.mjs::mightyShotDamage — module/combat/attack.mjs (flatBonus, строка в карточке); атаки Орд с листа — talentDamageBonus (module/sheets/horde-sheet.mjs). Распыление без бонуса; у Взрывного прибавка идёт цели прямого попадания при применении урона (combat/damage.mjs::directHitData)"
  },
  "rangedCore.core.onThisMark": {
    label: "Персонаж может без штрафов стрелять по невидимым целям, если засекает их методами, дающими только координаты (ауспекс, Mind Radiance),",
    source: "On This Mark / По Этим Координатам", reader: "module/rules/gunner-talents.mjs::onThisMarkActive — module/combat/attack.mjs (onThisMarkOn), module/sheets/attack-dialog.mjs (галочка #atk-on-this-mark), module/sheets/attack/dialog.mjs (запирает #atk-aim)"
  },
  "rangedCore.core.runAndGun": {
    label: "Совершая Натиск, персонаж может из любой точки пути за свободное действие выстрелить из не-тяжёлого оружия (не Избирательно),",
    source: "Run and Gun / Стрельба на Бегу",
    reader: "module/combat/movement-actions.mjs (declareCharge — метка и кнопки выстрела), module/combat/free-shot.mjs (runAndGunOfferHtml, activateFreeShot, consumeFreeShot, runAndGunLockedNow), module/rules/run-and-gun.mjs, module/sheets/attack/dialog.mjs (замок и «не считается Атакой»), module/sheets/tabs/gear.mjs (Сложить снимает замок). Работает и при Натиске через HUD-кнопку, и при Базе «Натиск» в окне атаки (combat/free-shot.mjs::chargeAttackGate/chargeAttackStarted, раз в Раунд)"
  },
  "rangedCore.core.saturationFire": {
    label: "При длинной/короткой очереди половина непопавших выстрелов (окр.▲) вместо этого попадает в укрытие цели или другое укрытие в 2м по выбору.",
    source: "Saturation Fire / Стрельба на Насыщение", reader: "module/rules/gunner-talents.mjs::saturationFireCoverShots — module/combat/attack.mjs (строка карточки о выстрелах в укрытие)"
  },
  "rangedCore.core.scanningAdvance": {
    label: "РЕАЛИЗОВАНО (16.09.2026, wdbc-1rno.27/.37): «Персонаж может провести Полудвижение и Караул как одно полное действие, а его сектор обстрела в Карауле увеличивается до 90°». Отдельный HUD-пункт «Сканирующее Продвижение» (2 ОД целиком, не 1+2) — отмечает Полудвижение (markMovedThisTurn, для Импульсного и т.п.) и объявляет Караул с потолком сектора 90° вместо 45°. ИНТЕРПРЕТАЦИЯ (честно зафиксирована, не проверялась отдельно): расширенный сектор даёт только ЭТА комбинированная декларация — обычный «Караул» без движения остаётся 45° даже при купленном Таланте, читая книжный текст как «сектор ЭТОГО совмещённого действия», а не общую надбавку Карaулу. Сам перевод токена (как и у любого другого действия Движения в системе) не автоматизирован — драг мышью, реаch-ring не показан (в отличие от declareHalfMove — его внутренний _showReachRing не экспортирован, честная мелкая недоделка).",
    source: "Scanning Advance / Сканирующее Продвижение",
    reader: "module/rules/overwatch.mjs (overwatchMaxArc/OVERWATCH_SCANNING_ADVANCE_MAX_ARC), module/combat/overwatch.mjs (overwatchMenuItems/declareOverwatch scanningAdvance)"
  },
  "rangedCore.core.sharpshooter": {
    label: "Персонаж уменьшает штраф на стрелковые атаки за Избирательные атаки или Размер цели ниже 0 ещё на 10.",
    source: "Sharpshooter / Меткий Стрелок", reader: "module/rules/gunner-talents.mjs::selectiveAimReduction — module/sheets/attack-dialog.mjs (aimHtml); Размер цели: правило core.sharpshooterSize (module/rules/library/core.mjs)"
  },
  "rangedCore.core.sniperAssassin": {
    label: "РЕАЛИЗОВАНО (wdbc-1rno.2): одиночный выстрел (rofMode==='single') из оружия со свойством Accurate при actor.system.aiming==='full' (Полное Прицеливание) получает wp.unseen=true и продлённую лестницу доп. кубиков урона (до 4 на 3/5/7/9 Успехов вместо обычных 2 на 3/5).",
    source: "Sniper Assassin / Снайпер-Убийца",
    reader: "module/rules/unseen-talents.mjs (hasSniperAssassin), module/combat/attack.mjs (sniperAssassinActive → wp.unseen/wp.sniperAssassin), module/combat/attack-outcome.mjs::bonusDamageDice (лестница 1/2/3/4 на 3/5/7/9)"
  },
  "rangedCore.core.stormOfLead": {
    label: "Стрелковые атаки персонажа короткими/длинными очередями, а также оружием со свойством Blast или Spray по Ордам наносят дополнительный урон в…",
    source: "Storm of Lead / Свинцовый Дождь",
    reader: "module/combat/horde-damage.mjs::talentMagBonus — +½BS.b (окр.▲) в Магнитуду по Орде от очереди (короткой/длинной), Blast и Spray; опознаётся по имени Таланта"
  },
  "rangedCore.core.sureShot": {
    label: "После успешного одиночного выстрела персонаж может потратить 1 Очко Бесчестия, чтобы противник получил −10 за каждый Успех на попадание на в…",
    source: "Sure Shot / Верный Выстрел", reader: "module/rules/gunner-talents.mjs::sureShotApplies — module/combat/attack.mjs (sureShotOn, штраф в dodgeMod), module/sheets/attack/talent-toggles.mjs (галочка)"
  },
  "rangedCore.core.tankHunter": {
    label: "Раз в Ход свободным действием персонаж может пройти Common Lore (War)−10, чтобы получить +2×I.",
    source: "Tank Hunter / Охотник на Танки",
    reader: "module/combat/tank-hunter.mjs (tankHunterForAttack, resolveTankHunterClick, clearTankHunterMemory), module/rules/tank-hunter.mjs; module/combat/attack.mjs (+2×I.b к Pen), module/combat/attack-card.mjs (кнопка «Опознать модель»), module/hooks.mjs (клик, конец боя). Модель техники = актор-источник; память на акторе стрелка до конца боя; опознать — только в бою"
  },
  "rangedCore.core.targetSelection": {
    label: "РЕАЛИЗОВАНО: «стрелять в цели, связанные в ближнем бою, без штрафов» — штраф −20 «Цель связана в рукопашной» снят; «его промахи никогда не попадают в союзников» (но могут в других врагов) — рикошет по цели, связанной в рукопашной, выбирает получателя только среди врагов и нейтралов стрелка. Не тронуто: штраф «Стрельба в рукопашную» (стрелок сам в контакте с целью).",
    source: "Target Selection / Выбор Целей",
    reader: "module/sheets/attack/mods.mjs::situationalMods — строка «Цель связана в рукопашной (с другим персонажем)» −20 обнуляется; module/rules/target-selection.mjs::misfireCandidates ← module/combat/attack.mjs (misfireHits: союзники стрелка и он сам выпадают из списка получателей рикошета). «Стрельба в рукопашную» (стрелок сам в контакте) не тронута"
  },
  "rangedCore.core.terrorSniper": {
    label: "Попадая Избирательной атакой оружием со свойством Accurate после любого Прицеливания, персонаж может пройти Intimidate(BS)+0; при Успехе враги в радиусе «Успехи» м от места попадания, видевшие попадание, проходят тест на Подавление +0 (−20, если знают, где стрелок).",
    source: "Terror Sniper / Снайпер Ужаса",
    reader: "module/combat/terror-sniper.mjs (resolveTerrorSniperClick, terrorSniperAffected, rollTerrorSniperSuppression), module/rules/terror-sniper.mjs; module/combat/attack.mjs (terrorSniperOffer), module/combat/attack-card.mjs (кнопка), module/hooks.mjs. Трактовка (Б): тест проходят все видевшие попадание враги, не знающие стрелка +0, знающие −20; «знает» по умолчанию — стрелок виден врагу (rules/vision-target.mjs, без стен), галочка в карточке"
  },
  "rangedCore.core.trackingAim": {
    label: "РЕАЛИЗОВАНО ЧАСТИЧНО (16.09.2026, wdbc-1rno.5): HUD-галочка «Упреждение» рядом с кнопками Прицеливания — включена, клик катает бесплатный P+0, успех гасит штраф −20 «Цель Бежит» на следующем дальнобойном выстреле. Из трёх книжных условий реализовано только это (единственное реально существующее в движке); «штраф за высоту» и «Таланты, дающие штрафы по Бег/Натиск целям» (Hard Target/Трудная Цель, сам не реализован) — честные архитектурные пробелы, отдельные тикеты wdbc-1rno.29 (Полёт/высота) и wdbc-1rno.30 (Hard Target).",
    source: "Tracking Aim / Прицел на Упреждение",
    reader: "module/rules/tracking-aim.mjs (hasTrackingAim), module/combat/aiming-action.mjs (declareAim/rollTrackingAimTest/toggleTrackingAimPending/trackingAimToggleState), module/sheets/attack-dialog.mjs (trackingAimIgnoresRunning — гасит runningMod), module/sheets/attack/dialog.mjs (сброс trackingAimActive первым дальнобойным выстрелом), module/combat/action-economy.mjs + module/combat/damage.mjs (тратится впустую любым иным действием, та же точка, что system.aiming)"
  },
  "techPower.cybertheurgy.psalmOfGuidance": {
    label: "РЕАЛИЗОВАНО ЧАСТИЧНО (16.09.2026, wdbc-1rno.5, находка 8/12): Техножрец с этим Техночудом, носящий экипированное оружие со свойством Cognis, платит Когницией (1/2) вместо ОД за Полу-/Полное Прицеливание — тихий фоллбэк на обычный ОД, если Когниции не хватает («может тратить», не обязан). «Посреди атаки с нескольких рук» (wdbc-1rno.32): в окне парной атаки выбор «Прицеливание — какой руке» получает «Обеим» — вторая Cognis-рука получает то же Прицеливание, что объявлено в HUD, за его цену в Когниции при броске (нет Когниции/не Cognis — отказ до броска). Объявить Прицеливание впервые прямо в окне нельзя — сначала HUD.",
    source: "Psalm of the Guidance / Псалом Наставления",
    reader: "module/rules/psalm-of-guidance.mjs (hasPsalmOfGuidance/actorHasEquippedCognisWeapon/psalmCognitionCost/canSpendCognition/spendCognition/psalmSecondHandAim), module/combat/aiming-action.mjs (declareAim/aimCostLabel), module/sheets/attack-dialog.mjs (радио «Обеим»), module/sheets/attack/dialog.mjs (psalmBothCost)"
  },
  "psychicPower.tzeentch.blessingOfMagnus": {
    label: "РЕАЛИЗОВАНО (wdbc-1rno.5, wdbc-1rno.34): пока сила поддерживается (item.system.isSustained) И актор тяжело/критически ранен (woundTier heavy/dying) И носит экипированное психосиловое оружие (weaponProp key:\"force\") — Полу-Прицеливание свободным действием. Только Полу- (книга Полное не упоминает). «+5×PR на тесты W» — НЕ здесь, а отдельной записью «Модификатор теста» (область W, +5×PR, когда тяжело/критически ранен) рядом: вторую вручную не добавлять. «Пси-Капюшон без капюшона» кода не требует: кнопка .psy-hood-btn капюшона не проверяет.",
    source: "Blessing of Magnus / Благословение Магнуса",
    reader: "module/rules/blessing-of-magnus.mjs (hasActiveBlessingOfMagnus/actorHasEquippedForceWeapon/blessingOfMagnusFreeHalfAim), module/rules/aiming.mjs (aimApCost)"
  },
  "rangedCore.core.trickShooter": {
    label: "Персонаж уменьшает на 30 штраф за атаки по необычным целям, не наносящим прямого урона персонажам (выстрел по летящей гранате, сбить шапку,",
    source: "Trick Shooter / Стрелок-Трюкач", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Trick Shooter / Стрелок-Трюкач»): галочка «+30» в окне атаки — ставит игрок при выстреле по необычной цели (летящая граната, шапка, монетка). Штраф за необычную цель назначает ГМ; галочка не должна давать больше, чем этот штраф."
  },
  "rangedCore.core.vigilance": {
    label: "РЕАЛИЗОВАНО (16.09.2026, wdbc-1rno.27/.37): «При определении очерёдности одновременных действий (Задержка, Караул), если действие персонажа — стрельба, он может использовать P вместо А». Задержка как отдельное действие в системе не реализована (Караул — единственный потребитель); при Карауле реагирующая сторона сравнивается по max(Ag.total, P.total), а не по одной Ag — тот же принцип «берётся лучшая из разрешённых», что у rules/initiative.mjs::initiativeCharKey.",
    source: "Vigilance / Бдительность",
    reader: "module/rules/simultaneous-action.mjs (reactingOrderCharTotal), module/combat/overwatch.mjs (offerOverwatchShot — hasVigilance → simultaneousActionWinner)"
  },
  // ── . — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite..voltageistBlast": {
    label: "Совершая Натиск с Техночудом Voltageist Shield в Процессах, может в конце своего Хода потратить 3⚙,",
    source: "Voltagheist Blast / Вольтагейст Взрыв", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Voltagheist Blast / Вольтагейст Взрыв»): кнопка «Вольтагейст Взрыв» (нужно Техночудо Voltagheist Shield) списывает 3 заряда, бросает 1d10+W.b E(El), Pen 0 и применяет урон токенам в радиусе ½W.b (окр.▲) вокруг себя — союзников (до W.b) можно…"
  },
  "elite..voltageistBubble": {
    label: "Имея в Процессах Техночудо Voltageist Shield, может выбрать получить иммунитет к эффектам вакуума и газов,",
    source: "Voltagheist Bubble / Вольтагейст Пузырь", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Voltagheist Bubble / Вольтагейст Пузырь»): module/rules/vacuum.mjs"
  },
  // ── Азуриани — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.azuriani.fullShelter": {
    label: "За полную смену персонаж может модифицировать рейнджерскую плетёную броню (и производные),",
    source: "Full Shelter / Полное Укрытие", reader: ""
  },
  "elite.azuriani.theCursedUnion": {
    label: "Персонаж может считать людей за эльдар в расчёте механики и теряет штраф на социальное взаимодействие с людьми. В конце каждой сессии,",
    source: "The Cursed Union / Проклятый Союз", reader: ""
  },
  // ── Дредноуты — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.drednouty.ashMantle": {
    label: "Может использовать орудия со свойством Spray, даже будучи связанным в рукопашной, и вместо обычного шаблона нанести попадание этим орудием п…",
    source: "Ash Mantle / Мантия Пепла", reader: "module/combat/dreadnought-talents.mjs::ashMantleActive/ashMantleNote (заметка с кнопкой на карточке атаки Spray, combat/attack.mjs) + targetAshMantleRing (кнопка .wh-ash-mantle-btn, module/hooks.mjs)"
  },
  "elite.drednouty.bastion": {
    label: "Подвергшись Тарану, может пройти тест Parry+0 со штрафом −10 за каждый Размер таранящей машины выше своего: при Успехе не получает урона и н…",
    source: "Bastion / Бастион", reader: "module/combat/dreadnought-talents.mjs::resolveBastion (кнопка .wh-ram-bastion-btn на карточке Тарана, combat/vehicle.mjs::_resolveRam; module/hooks.mjs)"
  },
  "elite.drednouty.coreMemories": {
    label: "Увеличивает максимум Здравомыслия на 5. Можно брать до I.b раз. Смоделировано (module/rules/dreadnought.mjs::sanityMax) — считается автоматически в prepareDerivedData.",
    source: "Core Memories / Ядро Воспоминаний", reader: "module/rules/dreadnought.mjs::sanityMax, module/rules/character.mjs"
  },
  "elite.drednouty.cruelty": {
    label: "Убив цель рукопашной атакой или стрелковой атакой в конечность, может потратить 1 Очко Бесчестия: немедленно заканчивает свой Ход и пропуска… Смоделирована только трата/бросок (кнопка панели ЗДРАВОМЫСЛИЕ: −1 Очко Бесчестия → +2d10 Здравомыслия) — условие (добита конечность) книга не проверяет автоматически, самоотчёт игрока.",
    source: "Cruelty / Жестокость (Дредноут)", reader: "module/rules/dreadnought.mjs::SANITY_RECOVERY_TALENTS, module/sheets/actor-sheet.mjs::onSanityTalentRecover"
  },
  "elite.drednouty.endurance": {
    label: "Когда пилот или Дредноут получает непоглощённый урон хотя бы 3 раза с конца своего предыдущего Хода — Очко Бесчестия: вернуть потерянное Здравомыслие, иммунитет до конца следующего Хода, +2d10 (кнопка панели Дредноута; счётчик ведётся сам).",
    source: "Endurance / Превозмогание", reader: "module/combat/endurance.mjs (счётчик попаданий, возврат, иммунитет); module/rules/dreadnought.mjs::SANITY_RECOVERY_TALENTS, module/sheets/actor-sheet.mjs::onSanityTalentRecover"
  },
  "elite.drednouty.ferumInfernus": {
    label: "Если Здравомыслие ниже ½Inf +5, каждый час восстанавливает 1 Здравомыслия. Смоделировано (module/rules/dreadnought.mjs::ferumInfernusActive/Threshold) — порог и индикатор «активна» считаются автоматически, тик +1 в час — кнопка панели (часовой таймер не тикает сам, тот же случай, что Электростимуляторы/Препараты).",
    source: "Ferum Infernus / Ферум Инфернус", reader: "module/rules/dreadnought.mjs::ferumInfernusActive, module/sheets/actor-sheet.mjs::onFerumInfernusTick"
  },
  "elite.drednouty.fistfulOfThunder": {
    label: "Попав по цели рукопашным орудием, может немедленно атаковать встроенным в него орудием ту же цель или другую в базовом контакте с ним и изна…",
    source: "Fistful of Thunder / Пригоршня Грома", reader: "module/combat/dreadnought-talents.mjs::fistfulNote/markFistful (кнопка .wh-fistful-btn после попадания в рукопашной) + fistfulBlocks (combat/attack.mjs: выстрел по той же цели без Избеганий)"
  },
  "elite.drednouty.ironWrath": {
    label: "Сохраняет способность стрелять как обычно и игнорирует штраф к BS от Ярости. В Ярости не обязан двигаться к ближайшей цели быстрее Шага,",
    source: "Iron Wrath / Железный Гнев", reader: "ЧАСТИЧНО: запись Конструктора на Таланте — возможность rage.noBsPenalty (module/rules/rage.mjs RAGE_NO_BS_PENALTY). Движение в Ярости — вручную"
  },
  "elite.drednouty.payback": {
    label: "Когда ненавистный противник наносит Дредноуту или пилоту непоглощённый урон, пилот может потратить Реакцию и немедленно атаковать этого прот…",
    source: "Payback / Расплата", reader: "module/combat/payback.mjs — кнопка ответной атаки на карточке урона (Ненавистный, непоглощённый урон, Здравомыслие выше 20)"
  },
  "elite.drednouty.superiority": {
    label: "Победив потенциально опасного противника (способного серьёзно навредить) с помощью нечестного преимущества, Смоделирована только трата/бросок (та же кнопка панели, что у Cruelty) — условие книга не проверяет автоматически, самоотчёт игрока.",
    source: "Superiority / Превосходство", reader: "module/rules/dreadnought.mjs::SANITY_RECOVERY_TALENTS, module/sheets/actor-sheet.mjs::onSanityTalentRecover"
  },
  "elite.drednouty.triumph": {
    label: "Убив рукопашной атакой или выстрелом в упор сильного противника (вражеского чемпиона, монстра или машину), Смоделирована только трата/бросок (та же кнопка панели, что у Cruelty) — условие книга не проверяет автоматически, самоотчёт игрока.",
    source: "Triumph / Триумф", reader: "module/rules/dreadnought.mjs::SANITY_RECOVERY_TALENTS, module/sheets/actor-sheet.mjs::onSanityTalentRecover"
  },
  "elite.drednouty.venerable": {
    label: "Использовав Избегание и всё равно получив попадание, может подставить под удар любую сторону,",
    source: "Venerable / Почтенный", reader: "module/combat/venerable.mjs (venerableAfterEvasion ← combat/walker.mjs Уклонение/Парирование Шагохода; venerableAdjustHit ← combat/damage.mjs ветка техники) + module/rules/venerable.mjs: сторона с наибольшей бронёй, Ходовая/Орудие → Корпус, первое попадание — переброс кубиков урона, меньший. Heroic Presence на Дредноут — вручную (Черта машины)"
  },
  // ── Книга_Пустоты\Варп_навигация — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.knigaPustoty.varpNavigatsiya.burdenOfResponsibility": {
    label: "Персонаж получает +5 к тестам Navigation (Warp) при навигировании корабля в варпе.",
    source: "Burden of Responsibility / Груз ответственности", reader: ""
  },
  "elite.knigaPustoty.varpNavigatsiya.corruptedLight": {
    label: "В регионах без света Астрономикона персонаж ориентируется на иной маяк варпа. При покровительстве Бога ориентируется на его царство (Нургл/К…",
    source: "Corrupted Light / Осквернённый Свет", reader: ""
  },
  "elite.knigaPustoty.varpNavigatsiya.eyeOfANeedle": {
    label: "Каждая купленная группа этого таланта считает, что относящиеся к ней корабли флотилии того же типа,",
    source: "Eye of a Needle / Игольное ушко", reader: ""
  },
  "elite.knigaPustoty.varpNavigatsiya.likeAtHome": {
    label: "Любые тесты Навыков на варп-путешествия в пределах выбранного варп-шторма, на выход/вход в него, получают +20.",
    source: "Like at Home / Как дома", reader: ""
  },
  "elite.knigaPustoty.varpNavigatsiya.navigatorPrimaris": {
    label: "При проведении через варп флотилий персонаж получает +10 ко всем тестам Navigation (Warp).",
    source: "Navigator Primaris / Навигатор Примарис", reader: ""
  },
  "elite.knigaPustoty.varpNavigatsiya.rideTheWaves": {
    label: "При Длительном Действии Варп-наведение персонаж может отказаться от обычных эффектов и вместо этого модифицировать последующие броски на эфф…",
    source: "Ride the Waves / Оседлать Волны", reader: ""
  },
  "elite.knigaPustoty.varpNavigatsiya.vectorizationMaster": {
    label: "При Длительном Действии Варп-наведение персонаж может принять −10 и при успехе расширить эффект и на Стрельбу, и на Движение с Поворотами.",
    source: "Vectorization Master / Мастер наведения", reader: ""
  },
  "elite.knigaPustoty.varpNavigatsiya.warpEngineExpert": {
    label: "При проведении флотилии через варп каждый несинхронизированный тип движка даёт штраф −5 вместо −10.",
    source: "Warp Engine Expert / Знаток варп-двигателей", reader: ""
  },
  // ── Книга_Пустоты\Ген_навигатора — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.knigaPustoty.genNavigatora.aGazeThatPiercesTheSoul": {
    label: "Выберите одну имеющуюся Силу навигатора — её применение получает +10.",
    source: "A Gaze that Pierces the Soul / Взгляд, что пронзает душу", reader: ""
  },
  "elite.knigaPustoty.genNavigatora.changingDestinyAndGenes": {
    label: "Получая Мутацию Навигатора, персонаж может кидать дважды и выбирать результат, а также модифицировать его на свой бонус Inf.",
    source: "Changing Destiny and Genes / Изменяя Судьбу и Гены", reader: ""
  },
  "elite.knigaPustoty.genNavigatora.concentratedGaze": {
    label: "Один раз за игровую встречу персонаж может заставить одного врага перебросить успешный тест сопротивления Силам навигатора.",
    source: "Concentrated Gaze / Сосредоточенный взгляд", reader: ""
  },
  "elite.knigaPustoty.genNavigatora.proximityToTheWarp": {
    label: "При применении Силы навигатора персонаж может потратить Очко Бесчестья, чтобы автоматически пройти тест (если важны успехи — считается,",
    source: "Proximity to the Warp / Близость к Варпу", reader: ""
  },
  "elite.knigaPustoty.genNavigatora.theEyeThatHasSeen": {
    label: "При получении новой мутации от Порчи (но не от приобретения новой Силы навигатора) персонаж может выбирать: бросать по таблице Мутаций навиг…",
    source: "The Eye that has Seen / Око Узревшее", reader: ""
  },
  // ── Книга_Пустоты\Дух_машины — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.knigaPustoty.duhMashiny.comprehensionOfTheEngine": {
    label: "Персонаж получает +10 к Длительному Действию Полный ход.",
    source: "Comprehension of the Engine / Постижение двигателя", reader: ""
  },
  "elite.knigaPustoty.duhMashiny.everyMinuteCounts": {
    label: "При Длительном Действии Срочный ремонт персонаж за очко Бесчестья может перекинуть бросок 1d5 на число СР длительности ремонта.",
    source: "Every Minute Counts / Каждая минута на счету", reader: ""
  },
  "elite.knigaPustoty.duhMashiny.omnissianCongregator": {
    label: "Персонаж получает +10 к Длительному Действию Помощь Духу Машины.",
    source: "Omnissian Congregator / Омниссианский конгрегатор", reader: ""
  },
  "elite.knigaPustoty.duhMashiny.patchingTheSacredFrame": {
    label: "Руководя Длительным ремонтом силами экипажа, при успехе персонаж восстанавливает дополнительно свой I.b очков прочности корпуса.",
    source: "Patching the Sacred Frame / Латание священного корпуса", reader: ""
  },
  // ── Книга_Пустоты\Псайкер — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.knigaPustoty.psayker.astrotelepathicResonance": {
    label: "Персонаж может объединять других астропатов (с психосилой Astral Telepathy) в хоры, получая от них Помощь по обычным правилам с максимальным…",
    source: "Astrotelepathic Resonance / Астротелепатический резонанс", reader: ""
  },
  // ── Книга_Пустоты\Пустотный_Волк — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.knigaPustoty.pustotnyyVolk.boarder": {
    label: "Руководя или отражая Действия Абордаж и Ударил-отступил, персонаж получает +10 ко всем своим тестам.",
    source: "Boarder / Абордажник", reader: ""
  },
  "elite.knigaPustoty.pustotnyyVolk.calculationOfTrajectories": {
    label: "Стреляя по противнику, подвергшемуся успешному Длительному Действию Захват Цели, персонаж получает дополнительный +5.",
    source: "Calculation of Trajectories / Расчёт траекторий", reader: ""
  },
  "elite.knigaPustoty.pustotnyyVolk.chaoticPattern": {
    label: "Персонаж получает +10 к тестам маневра Уклонение.",
    source: "Chaotic Pattern / Хаотичный паттерн", reader: ""
  },
  "elite.knigaPustoty.pustotnyyVolk.flightCommander": {
    label: "Раз в СХ персонаж может перебросить проваленный тест Operate (Voidship), когда лично руководит звеном малых судов.",
    source: "Flight Commander / Командир звена", reader: ""
  },
  "elite.knigaPustoty.pustotnyyVolk.holdTheHelm": {
    label: "Один раз в СХ персонаж может перебросить любой проваленный тест при действиях Маневра.",
    source: "Hold the Helm / Держи штурвал", reader: ""
  },
  "elite.knigaPustoty.pustotnyyVolk.knowTheEnemy": {
    label: "При успешном тесте Направленной Авгурии считается, что персонаж выкинул на один успех больше.",
    source: "Know the Enemy / Познай врага", reader: ""
  },
  "elite.knigaPustoty.pustotnyyVolk.masterGunner": {
    label: "Раз в СХ персонаж может перебрасывать один проваленный тест при действиях Стрельбы.",
    source: "Master Gunner / Мастер-канонир", reader: ""
  },
  "elite.knigaPustoty.pustotnyyVolk.unityWithTheAugurs": {
    label: "Раз в СХ персонаж может перебросить проваленный тест, использующий DT.",
    source: "Unity with the Augurs / Единение с авгурами", reader: ""
  },
  "elite.knigaPustoty.pustotnyyVolk.voxSilence": {
    label: "Персонаж получает +20 к Длительному Действию Заглушить коммуникации.",
    source: "Vox Silence / Вокс-тишина", reader: ""
  },
  // ── Книга_Пустоты\Пустоход — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.knigaPustoty.pustohod.appealToTheCrew": {
    label: "При совершении Длительного Действия Навались персонаж получает +10 на этот тест.",
    source: "Appeal to the Crew / Воззвание к экипажу", reader: ""
  },
  "elite.knigaPustoty.pustohod.byTheCaptainSWill": {
    label: "Когда персонаж предпринимает корабельные Действия, использующие Command, он получает +10 к этим тестам.",
    source: "By the Captain's Will / По воле капитана", reader: ""
  },
  "elite.knigaPustoty.pustohod.captainOnTheBridge": {
    label: "Во время СХ, находясь на мостике и отдавая приказы видящим/слышащим его, персонаж за СД может дать +10 к любому корабельному действию.",
    source: "Captain on the Bridge / Капитан на мостике", reader: ""
  },
  "elite.knigaPustoty.pustohod.chartaArtifex": {
    label: "Персонаж получает +10 ко всем тестам на Awareness и P, проводимым во время путешествия в варпе и при обнаружении звёздных явлений.",
    source: "Charta-artifex / Карто-артифекс", reader: ""
  },
  "elite.knigaPustoty.pustohod.continuationOfFleshAndSoul": {
    label: "При броске на Искажения персонаж может изменить результат по таблице на свой Inf.b в любую сторону (как при получении Даров Богов),",
    source: "Continuation of Flesh and Soul / Продолжение плоти и души", reader: ""
  },
  "elite.knigaPustoty.pustohod.disciplinaryOfficer": {
    label: "Пока персонаж на борту, тесты Command с участием экипажа корабля не получают штрафов за снижение CM.",
    source: "Disciplinary Officer / Надзиратель за дисциплиной", reader: ""
  },
  "elite.knigaPustoty.pustohod.divisionOfSpoils": {
    label: "Когда жертвуется хотя бы 1 Inf на восстановление CM, персонаж может сделать дополнительный тест Commerce (+0) и восстановить ещё 1 очко CM з…",
    source: "Division of Spoils / Делёж добычи", reader: ""
  },
  "elite.knigaPustoty.pustohod.fireFighter": {
    label: "Персонаж получает +20 ко всем тестам Command, проводимым для борьбы с пожаром на борту.",
    source: "Fire Fighter / Борец с огнём", reader: ""
  },
  "elite.knigaPustoty.pustohod.firstAfterTheGods": {
    label: "Персонаж может тратить Очки Бесчестья на переброс любых проваленных корабельных Действий, предпринятых NPC, другими игроками или через CR.",
    source: "First After the Gods / Первый после богов", reader: ""
  },
  "elite.knigaPustoty.pustohod.guidingHand": {
    label: "Проводя как минимум Смену работы в день, пока он на борту, CR растёт на 5 при Trade (Voidfarer) +10, на 10 — при +20 и на +15 при +30.",
    source: "Guiding Hand / Направляющая рука", reader: ""
  },
  "elite.knigaPustoty.pustohod.manipulationOfFacts": {
    label: "Персонаж получает +10 к тестам Длительного Действия Дезинформация.",
    source: "Manipulation of Facts / Манипулирование фактами", reader: ""
  },
  "elite.knigaPustoty.pustohod.mutantRecruitment": {
    label: "Сразу после космического боя персонаж может совершить набег на нижние палубы, заменив часть мёртвого экипажа рабами-мутантами: корабль восст…",
    source: "Mutant Recruitment / Вербовка мутантов", reader: ""
  },
  "elite.knigaPustoty.pustohod.pityOfWarp": {
    label: "При использовании ритуала Очищения, если персонаж не провалил тест, ему не нужно делать проверку Inf, чтобы не получить Порчу самому.",
    source: "Pity of Warp / Жалость варпа", reader: ""
  },
  "elite.knigaPustoty.pustohod.preservationOfAnUndefiledSpirit": {
    label: "При проведении ритуалов Очищения от Осквернения персонаж получает +10 к тесту вне зависимости от избранного метода.",
    source: "Preservation of an Undefiled Spirit / Сохранение неосквернённого духа", reader: ""
  },
  "elite.knigaPustoty.pustohod.rationRationing": {
    label: "Удваивает эффективные запасы судна, давая ему трейт Travel Supplies (X), где X — текущее значение запасов (обычно 6, если нет этого трейта),",
    source: "Ration Rationing / Нормирование пайков", reader: ""
  },
  "elite.knigaPustoty.pustohod.ruthlessSorting": {
    label: "Персонаж получает +10 к Длительному Действию Сортировка раненых.",
    source: "Ruthless Sorting / Безжалостная сортировка", reader: ""
  },
  "elite.knigaPustoty.pustohod.theFactotumCase": {
    label: "При приобретении узлов и реквизиции на обслуживание пустолёта персонаж получает +10.",
    source: "The Factotum Case / Дело Фактотума",
    reader: "module/rules/requisition-talents.mjs::requisitionTalentRules — +10 автоматически при приобретении узла корабля (режим «Узел корабля» окна «Достать снаряжение», ctx.requisitionNode; Книга Пустоты, «Реквизиция узлов») и галочкой +10 «реквизиция на обслуживание пустолёта» в обычном тесте «Достать снаряжение»"
  },
  "elite.knigaPustoty.pustohod.thirstForDesecration": {
    label: "При проведении ритуала Осквернения Пустотного Титана персонаж получает +10 к тестам.",
    source: "Thirst for Desecration / Жажда осквернения", reader: ""
  },
  "elite.knigaPustoty.pustohod.toyOfTheGodsChosen": {
    label: "При броске на Искажения персонаж может бросить дважды и выбрать результат.",
    source: "Toy of the Gods' Chosen / Игрушка избранника богов", reader: ""
  },
  "elite.knigaPustoty.pustohod.viciousSigils": {
    label: "Руководя Длительным действием Ударил-отступил, персонаж может осквернить палубы и узлы вражеского корабля,",
    source: "Vicious Sigils / Порочные сигилы", reader: ""
  },
  "elite.knigaPustoty.pustohod.whateverTheChildEnjoys": {
    label: "При проведении ритуала Очищения персонаж получает Очки Порчи лишь при провале теста.",
    source: "Whatever the Child Enjoys / Чем бы дитя ни тешилось", reader: ""
  },
  // ── Таланты_Астартес\Повелители_Ночи — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.talantyAstartes.poveliteliNochi.propheticVision": {
    label: "Персонаж может раз в Раунд перебросить любой свой тест, но его тесты против Рока Ночного Призрака становятся W+0 вместо W+10.",
    source: "Prophetic Vision / Пророческое Видение", reader: "ЧАСТИЧНО: запись Конструктора kind:reroll (любой тест, лучший из двух). «Раз в Раунд» и W+0 против Рока — вручную"
  },
  "elite.talantyAstartes.poveliteliNochi.theLongNightmare": {
    label: "Когда ГМ посылает персонажу пророческий сон с его смертью, он может пройти тест W+20 и при Успехе растянуть сон на 2 часа за каждый Успех,",
    source: "The Long Nightmare / Долгий Кошмар", reader: "packs-src Долгий Кошмар: kind:\"script\" → combat/trait-test.mjs::rollTraitTest (W+20, часы сна = 2×Успехи на карточке)"
  },
  // ── Таланты_одержимых\Дары___Движение — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.talantyOderzhimyh.daryDvizhenie.beastLegs": {
    label: "Digitigrade (4) + Deadly Natural Weapon (Копыта) от Проявления; если руки — когти, ещё Quadruped (1).",
    source: "Beast Legs / Дар: Звериные Ноги", reader: "module/apps/mechanics.mjs (kind:\"integralAttack\") + module/rules/invocation-natural.mjs invocationNaturalAdd() — рейтинг DNW от Проявления по Порче (wdbc-o368c); Digitigrade (4) — kind:\"trait\"; Quadruped при когтях — module/rules/twin-spirit.mjs::manifestTraitPlan"
  },
  "elite.talantyOderzhimyh.daryDvizhenie.fluidForm": {
    label: "Amorphous + Crawler: просачивается через узкие проходы, облепляет врага.",
    source: "Fluid Form / Дар: Текучий", reader: "module/apps/twin-spirit.mjs::syncManifestTraits — Черты Amorphous и Crawler на время Проявления (rules/twin-spirit.mjs::manifestTraitPlan)"
  },
  "elite.talantyOderzhimyh.daryDvizhenie.spiderClimb": {
    label: "Ходьба по стенам/потолку: ½ SPD ногами, полная на четвереньках.",
    source: "Spider Climb / Дар: Паук", reader: "ЧАСТИЧНО: module/sheets/tabs/possession.mjs — скорость по стенам (½ ногами, полная на четвереньках) на вкладке. Вертикаль на карте — вручную"
  },
  "elite.talantyOderzhimyh.daryDvizhenie.wings": {
    label: "Flyer (A.b×2). Несовместим с «Руки на Спине».",
    source: "Wings / Дар: Крылья", reader: "module/rules/character/movement.mjs (SPD в полёте A.b×2) и module/combat/movement-actions.mjs actorCanFly/actorHasFlyer — пока демон проявлен (rules/predicates.mjs::manifestedGift)"
  },
  // ── Таланты_одержимых\Дары___Единение — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.talantyOderzhimyh.daryEdinenie.brotherhood": {
    label: "Доп. пара рук (Multiple Arms +2) на WS/BS/S/A демона; демон призывает Daemonic Armament (Демонетка — клинки/клешни,",
    source: "Brotherhood / Дар: Братство", reader: "ЧАСТИЧНО: module/rules/hands.mjs::brotherhoodArms — +2 руки и Multiple Arms в Проявлении; module/rules/brotherhood-arms.mjs — галочка «рукой демона»: WS/BS/S/A демона в тесте и атаке, урон рукопашной с S.b демона (combat/attack.mjs). Daemonic Armament — за столом"
  },
  "elite.talantyOderzhimyh.daryEdinenie.locusOfTheSymbiote": {
    label: "Излучает Локус демона (можно менять); действует на всех дружественных Одержимых в Проявлении. Только для Высших Одержимых.",
    source: "Locus of the Symbiote / Дар: Локус Симбиоза", reader: "module/apps/twin-spirit.mjs::syncSymbioteLocus — аура (regions/auras.mjs, requireManifested) с Локусами листа демона, радиус ½W демона"
  },
  "elite.talantyOderzhimyh.daryEdinenie.mentor": {
    label: "Хост получает до 3 Навыков/Талантов уровня демона (если демон позволяет); набор меняется при активации.",
    source: "Mentor / Дар: Ментор", reader: "module/apps/twin-spirit.mjs::chooseMentor — до 3 Талантов/Навыков с листа демона до конца Проявления (clearMentor), групповые Навыки — тоже"
  },
  "elite.talantyOderzhimyh.daryEdinenie.stacking": {
    label: "Daemonic Presence (10/10) + способности по демону (зависит от Двойного Духа — см. блок Наслоения).",
    source: "Stacking / Дар: Наслоение", reader: "ЧАСТИЧНО: module/apps/twin-spirit.mjs::syncManifestTraits — Daemonic Presence (10/10) и Черты Наслоения демона (rules/twin-spirit.mjs::STACKING_TRAITS). Свойства оружия Катарта/Чумоноса — вручную"
  },
  "elite.talantyOderzhimyh.daryEdinenie.twoFaced": {
    label: "Доп. глаза/рот второй души: 2 броска Awareness; неконтролирующая душа получает полудействие только на общение/Команду/Запугивание/Baleful Di…",
    source: "Two-Faced / Дар: Двуликий", reader: "ЧАСТИЧНО: запись Конструктора kind:reroll (Awareness, лучший из двух) — галочка в Проявлении"
  },
  "elite.talantyOderzhimyh.daryEdinenie.warpSight": {
    label: "Warp Sight и Unnatural Senses (W.b демона).",
    source: "Warp Sight / Дар: Варп-Зрение", reader: "module/rules/predicates.mjs::hasWarpSightNow (Незримые атаки, Притупление) и rules/blindness.mjs — только в Проявлении"
  },
  // ── Таланты_одержимых\Дары___Защита — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.talantyOderzhimyh.daryZaschita.auraOfChaos": {
    label: "Мерцает между реальностью и Варпом: не перегружающийся сквозной силовой щит 1-W демона; на любом дубле при успехе — Феномен.",
    source: "Aura of Chaos / Дар: Аура Хаоса", reader: "module/apps/twin-spirit.mjs::syncAuraOfChaos (сквозной чародейский щит 1-W демона) + module/combat/damage.mjs — Феномен на дубле (rules/twin-spirit.mjs::auraOfChaosPhenomenon)"
  },
  "elite.talantyOderzhimyh.daryZaschita.carapace": {
    label: "Natural Armour (Cor.b), не складывается с носимой бронёй.",
    source: "Carapace / Дар: Панцирь", reader: "module/rules/character.mjs — блок Проявления (giftNamesOf «Панцирь»): Natural Armour Cor.b"
  },
  "elite.talantyOderzhimyh.daryZaschita.giant": {
    label: "+1 Размер, +10 S, +10 к макс. и текущим Ранам (без бонуса +1 SPD от Размера).",
    source: "Giant / Дар: Гигант", reader: "module/rules/character.mjs (giftNamesOf «Гигант»: +1 Размер без SPD, +10 S, +10 к максимуму Ран в Проявлении) + module/sheets/tabs/possession.mjs (+10 к текущим Ранам при входе, откат при выходе); тесты test/sheets/possession-giant-exit.test.mjs, test/documents/size-reaches-movement.test.mjs"
  },
  "elite.talantyOderzhimyh.daryZaschita.regeneration": {
    label: "Regeneration (½Cor.b, окр.▲); активация на Cor+0 вместо Т+0. Не лечит урон от Sanctified.",
    source: "Regeneration / Дар: Регенерация", reader: "module/rules/rubric-sorcerer.mjs::regenerationSource — ½Cor.b, тест Cor+0, только в Проявлении"
  },
  "elite.talantyOderzhimyh.daryZaschita.veilOfDarkness": {
    label: "Облако тьмы: все зрячие атаки по нему −20.",
    source: "Veil of Darkness / Дар: Завеса Тьмы", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Veil of Darkness / Дар: Завеса Тьмы»): module/sheets/attack/mods.mjs"
  },
  // ── Таланты_одержимых\Дары___Оружие — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.talantyOderzhimyh.daryOruzhie.fusion": {
    label: "Рукопашное оружие сливается с рукой: Reinforced, нельзя менять хват, двуручное — одной рукой, получает Дары-усилители.",
    source: "Fusion / Дар: Слияние", reader: "module/rules/possession-weapon-gifts.mjs — кнопка выбора оружия (combat/possession-fusion.mjs), Reinforced в Проявлении"
  },
  "elite.talantyOderzhimyh.daryOruzhie.gunArm": {
    label: "Пистолет/винтовка втягивается в предплечье: одной рукой без штрафов, не тратит боеприпасы; Reinforced, Wrist, Дары-усилители.",
    source: "Gun Arm / Дар: Рука-Пушка", reader: "module/rules/gun-arm.mjs (одной рукой, без стандартных боеприпасов); module/rules/possession-weapon-gifts.mjs (Reinforced, Wrist, Дары-усилители)"
  },
  // ── Таланты_одержимых\Дары___Трансформация — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.talantyOderzhimyh.daryTransformatsiya.horns": {
    label: "Deadly Natural Weapon (Рога) от Проявления.",
    source: "Horns / Дар: Рога", reader: "module/apps/mechanics.mjs (kind:\"integralAttack\") + module/rules/invocation-natural.mjs invocationNaturalAdd() — рейтинг DNW от Проявления по Порче (wdbc-o368c)"
  },
  "elite.talantyOderzhimyh.daryTransformatsiya.manyEyed": {
    label: "Круговое зрение; выглядывает из укрытия рукой/ногой вместо головы.",
    source: "Many-Eyed / Дар: Многоглазый", reader: "module/rules/possession-talents.mjs::manyEyedSightAngle (360° в Проявлении) → module/combat/facing.mjs::isOutsideDefenderView"
  },
  "elite.talantyOderzhimyh.daryTransformatsiya.massiveMaw": {
    label: "Bite + Deadly Natural Weapon (Укус) от Проявления; при попадании укусом — Захват; может не наносить урон.",
    source: "Massive Maw / Дар: Огромная Пасть", reader: "module/apps/mechanics.mjs (kind:\"integralAttack\") + module/rules/invocation-natural.mjs invocationNaturalAdd() — рейтинг DNW от Проявления по Порче (wdbc-o368c); Захват при попадании — module/combat/possession-maw.mjs (кнопка карточки)"
  },
  "elite.talantyOderzhimyh.daryTransformatsiya.maw": {
    label: "Bite с рейтингом Deadly Natural Weapon от Проявления.",
    source: "Maw / Дар: Пасть", reader: "module/apps/mechanics.mjs (kind:\"integralAttack\") + module/rules/invocation-natural.mjs invocationNaturalAdd() — рейтинг DNW от Проявления по Порче (wdbc-o368c); укус только в Борьбе — combat/grapple.mjs"
  },
  // ── Таланты_одержимых\Дары___Усилители — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.talantyOderzhimyh.daryUsiliteli.bladesOfTheSoul": {
    label: "Оружие получает Warp Weapon, но урон уменьшается до поглощения вдвое (окр.▲).",
    source: "Blades of the Soul / Дар: Лезвия Душ", reader: "module/rules/possession-weapon-gifts.mjs — Warp Weapon слитому оружию в Проявлении; possessionWeaponGiftDamage.halve — урон до поглощения вдвое в combat/attack.mjs"
  },
  "elite.talantyOderzhimyh.daryUsiliteli.daemonicVenom": {
    label: "Оружие получает Felling (½Cor.b, окр.▲) и Toxic (½Cor.b, окр.▲).",
    source: "Daemonic Venom / Дар: Демонический Яд", reader: "module/rules/possession-weapon-gifts.mjs — Felling и Toxic (½Cor.b) слитому оружию в Проявлении"
  },
  "elite.talantyOderzhimyh.daryUsiliteli.lightningField": {
    label: "Оружие: +2 Dmg и Pen, наносит E, получает Power Field.",
    source: "Lightning Field / Дар: Молниевое Поле", reader: "module/rules/possession-weapon-gifts.mjs — Power Field слитому оружию в Проявлении; possessionWeaponGiftDamage — +2 Dmg/Pen и тип E в combat/attack.mjs"
  },
  "elite.talantyOderzhimyh.daryUsiliteli.warpflame": {
    label: "Оружие наносит E(Fl) и получает Flame.",
    source: "Warpflame / Дар: Варп-Пламя", reader: "module/rules/possession-weapon-gifts.mjs — Flame слитому оружию в Проявлении; possessionWeaponGiftDamage — тип E(Fl) в combat/attack.mjs"
  },
  // ── Таланты_одержимых\Таланты_архетипа — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.talantyOderzhimyh.talantyArhetipa.greaterPossessed": {
    label: "Демон возвышается в Герольда с Inf = ½ Inf Одержимого; Фавор 75xp/Inf, ОБ герольда из Inf.b. Локусы не действуют изнутри.",
    source: "Greater Possessed / Высший Одержимый", reader: "module/apps/twin-spirit.mjs::ascendTwinDemon(\"greater\") — ранг Герольда и Inf = ½ Inf хоста на листе демона"
  },
  "elite.talantyOderzhimyh.talantyArhetipa.introspection": {
    label: "+бонус FL (Daemons) на общение с демоном; раз в Ход Charm/Logic vs W демона — уговорить проявить +1 Дар.",
    source: "Introspection / Интроспекция", reader: "module/apps/twin-spirit.mjs::rollIntrospection — встречный Charm/Logic vs W демона, +1 Дар (rules/twin-spirit.mjs::introspectionExtraGift)"
  },
  "elite.talantyOderzhimyh.talantyArhetipa.realityRipple": {
    label: "Проявление или смена любого числа Даров за свободное действие, получая 1 Порчи.",
    source: "Reality Ripple / Рябь Реальности", reader: "module/sheets/tabs/possession.mjs::toggleManifest — в бою Проявление за полудействие, с Талантом выбор «свободно за 1 Порчу»; ::realityRippleSwapGifts — смена Даров за свободное действие и 1 Порчу (кнопка .poss-reality-ripple-btn, флаг контекста possession.realityRipple)"
  },
  "elite.talantyOderzhimyh.talantyArhetipa.risingTogether": {
    label: "Демон становится Возвышенным (вариации выбирает игрок).",
    source: "Rising Together / Восходя Вместе", reader: "module/apps/twin-spirit.mjs::ascendTwinDemon(\"rising\") — ранг Возвышенного на листе демона"
  },
  "elite.talantyOderzhimyh.talantyArhetipa.sharedDefense": {
    label: "Доп. Реакция, тратит её только неконтролирующая тело душа (свои Хар-ки/Навыки без Проявления и Даров).",
    source: "Shared Defense / Общая Защита", reader: "module/combat/body-control.mjs::chooseSharedDefense/spendSharedDefense ← combat/defense.mjs (_performDodge/_performParry): в бою окно «тело или вторая душа», доп. Реакция раз в Раунд; бросок по A/WS и Навыку неконтролирующей души (демон — связанный лист, хост — свой) без поправок Даров и подмены WS/BS (rules/body-control.mjs::secondSoulDefence/withoutPossessionMods)"
  },
  "elite.talantyOderzhimyh.talantyArhetipa.sharedPain": {
    label: "В Проявлении: потратить ОБ, уменьшить непоглощённый урон до 1; проигнорированный урон переносится на дух демона.",
    source: "Shared Pain / Общая Боль", reader: "module/combat/shared-pain.mjs (sharedPainOffer: окно перед применением Ран), module/combat/damage.mjs (после Гнили Внутри)"
  },
  "elite.talantyOderzhimyh.talantyArhetipa.sharedPath": {
    label: "−1 к максимуму Очков Бесчестия, но демон получает 3 своих ОБ (может тратить даже когда телом правит хост).",
    source: "Shared Path / Общий Путь", reader: "ЧАСТИЧНО: запись Конструктора kind:poolMax (infamy −1). Собственные 3 ОБ демона — вручную"
  },
  "elite.talantyOderzhimyh.talantyArhetipa.sharedSlaughter": {
    label: "В Проявлении считается двумя персонажами для численного превосходства; раз в Ход переброс промаха меньшим WS/BS.",
    source: "Shared Slaughter / Общая Бойня", reader: "module/rules/possession-talents.mjs::outnumberWeight (за двоих в Проявлении) → module/combat/tactical-map.mjs::meleeContactCount; переброс промаха — module/hooks.mjs (меню Очков, rules/twin-spirit.mjs::sharedSlaughterThreshold)"
  },
  "elite.talantyOderzhimyh.talantyArhetipa.sharedSorcery": {
    label: "Неконтролирующая душа раз в Раунд манифестирует психосилу (своб./полу-/полное действие; штраф-простой после полу-/полного).",
    source: "Shared Sorcery / Общее Колдовство", reader: "module/apps/twin-spirit.mjs::castSharedSorcery — психосила с листа демона, раз в Раунд и простой (rules/twin-spirit.mjs::sharedSorceryAvailable)"
  },
  "elite.talantyOderzhimyh.talantyArhetipa.switch": {
    label: "Хост или демон раз в Ход за свободное действие передаёт контроль над телом другому.",
    source: "Switch / Подменить", reader: "кнопка Таланта (kind:script usePossessedSwitch) → module/combat/body-control.mjs::useSwitch: метка bodyControl (кто ведёт тело), раз в Ход в бою, карточка в чат. Захват тела демоном тестом W vs W — вручную"
  },
  // ── Элитные_архетипы\Архимаг — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.arhimag.exemptus": {
    label: "Умеют вырывать нити, связывающие умирающего псайкера с его дисциплиной, и вплетать в свою душу. Когда в поле зрения умирает другой псайкер,",
    source: "Exemptus / Экземптус", reader: "module/combat/archmagus.mjs::useExemptus (кнопка Таланта)"
  },
  "elite.elitnyeArhetipy.arhimag.innerEye": {
    label: "Эмпирейный взор фокусируется, не упуская ни одно заклинание. После успешного теста на Пси-Чутьё, может потратить Очко Бесчестия,",
    source: "Inner Eye / Внутренний Глаз", reader: "module/combat/archmagus.mjs::useInnerEye → sheets/tabs/psychic.mjs::rollPsyniscience (innerEyePsyniscience)"
  },
  "elite.elitnyeArhetipy.arhimag.mirrorSoul": {
    label: "Создаёт в Варпе копию своей души, поддерживающую отдельные плетения психической энергии.",
    source: "Mirror Soul / Зеркальная Душа", reader: "module/combat/archmagus.mjs::useMirrorSoul → rules/archmagus-talents.mjs::mirrorSoulCost (rules/character.mjs, тPR)"
  },
  "elite.elitnyeArhetipy.arhimag.mysticFeint": {
    label: "Позволяет оставлять ложные следы своего колдовства в Варпе. При манифестации психосилы с Чародейским Посохом может пройти тест Deceive+0,",
    source: "Mystic Feint / Мистический Финт", reader: "module/combat/archmagus.mjs::useMysticFeint (кнопка Таланта)"
  },
  "elite.elitnyeArhetipy.arhimag.savantImmaterial": {
    label: "Известен обширным арсеналом психосил и скоростью их освоения. Изучая любую психосилу,",
    source: "Savant Immaterial / Савант Имматериал", reader: "module/combat/archmagus.mjs::useSavantImmaterial (кнопка Таланта)"
  },
  "elite.elitnyeArhetipy.arhimag.unlimitedPower": {
    label: "Невероятная мистическая сила пробивает контрмеры оппонентов. При манифестации психосилы,",
    source: "Unlimited Power / Безграничная Сила", reader: "module/combat/archmagus.mjs::useUnlimitedPower (кнопка Таланта)"
  },
  // ── Элитные_архетипы\Архимагос — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.arhimagos.archDominus": {
    label: "Когитаторы и банки данных обрабатывают командные данные на множество потоков одновременно.",
    source: "Arch-Dominus / Архи-Доминус", reader: "combat/archmagos.mjs::useArchDominusCommand (кнопка: Команда за 2/4 ⚙ → sheets/tabs/command.mjs::rollCommand), rules/archmagos-talents.mjs::avatarOfMetalCost (−1 ⚙ Аватару)"
  },
  "elite.elitnyeArhetipy.arhimagos.avatarOfMetal": {
    label: "Разум полностью перехватывает контроль над одним из слуг. В свой Ход может взять под прямой контроль одного из подчинённых,",
    source: "Avatar of Metal / Аватар Металла", reader: "combat/archmagos.mjs::useAvatarOfMetal (I Архимагоса вместо WS/BS слуги), «Под контролем» — combat/actor-control-sync.mjs::syncAvatarControl (права, Инициатива, Очко Бесчестия), Процесс — rules/technomystic-talents.mjs::processCostTotal ← archmagos-talents.mjs::avatarProcessCost"
  },
  "elite.elitnyeArhetipy.arhimagos.concordax": {
    label: "Достигает истинного машинного единения со слугами, сливая их сознание в единый вычислительный хор.",
    source: "Concordax / Конкордакс", reader: "combat/archmagos.mjs — источник правил «archmagosConcordax» (бонус ко всем тестам, кроме T, Архимагосу и машинным слугам «Под моим Присутствием»)"
  },
  "elite.elitnyeArhetipy.arhimagos.dogmatix": {
    label: "Мощь бинарных инкантаций сокрушает ноосферное присутствие низших Механикум. Удваивает все Успехи на встречных тестах Tech-Use, как в атаке,",
    source: "Dogmatix / Догматикс", reader: "packs-src Dogmatix: testMod skill:techUse modValueMode successMul ×2 → rules/kind-outcome.mjs"
  },
  "elite.elitnyeArhetipy.arhimagos.infernax": {
    label: "Власть над машинами столь велика, что сковывает даже заключённых в них демонов. Считает демонические машины машинами, а не демонами,",
    source: "Infernax / Инфернакс", reader: "rules/archmagos-talents.mjs::isMachineServant (демоническая машина — машина для Конкордакса, калибровки, Аватара)"
  },
  "elite.elitnyeArhetipy.arhimagos.visioIrae": {
    label: "Ноосферный облик внушает благоговейный ужас в холодные механические сердца. Может потратить Очко Бесчестия,",
    source: "Visio Irae / Лик Гнева", reader: "combat/archmagos.mjs::useVisioIrae (Очко Бесчестия → Талант включён до конца боя/сцены, Страх 3), снятие — combat/mech1-hooks.mjs"
  },
  // ── Элитные_архетипы\Архонт — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.arhont.ascendOfWeapon": {
    label: "Можно брать до ½ Inf.b (окр. вверх) раз. Беря талант, выбирает любое своё оружие и превращает его в оружие Наследия,",
    source: "Ascend of Weapon / Возвышение Оружия", reader: ""
  },
  "elite.elitnyeArhetipy.arhont.deviousMind": {
    label: "Чувствует использование Очков Бесчестия и Очков Судьбы в радиусе Inf метров. За Реакцию может пройти тест Inf+0 и при успехе отменить эффект…",
    source: "Devious Mind / Коварный Ум", reader: ""
  },
  "elite.elitnyeArhetipy.arhont.fightDieInMyName": {
    label: "Видя, что подчинённые боятся сражаться, в шоке или подавлены огнём, за Свободное действие проходит тест Command(Inf)−30 и при успехе даёт вс…",
    source: "Fight, Die In My Name! / В Бой! Умрите Во Имя Меня!", reader: ""
  },
  "elite.elitnyeArhetipy.arhont.overlord": {
    label: "Может тратить по 3 Очка Боли, чтобы перебрасывать любой свой тест, даже если уже перебрасывал его ранее.",
    source: "Overlord / Повелитель", reader: ""
  },
  "elite.elitnyeArhetipy.arhont.terrifyingPresence": {
    label: "Все подчинённые Архонта, включая его самого, получают +½ Inf (окр. вверх) Архонта на все соревновательные тесты против психосил,",
    source: "Terrifying Presence / Ужасающее Присутствие", reader: ""
  },
  // ── Элитные_архетипы\Берсерк_Кхорна — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.berserkKhorna.bloodOffering": {
    label: "Когда с лезвий стекает кровь жизни, мощь Владыки Резни пробивает барьеры и трюки трусливых чародеев и демонов.",
    source: "Blood Offering / Кровавое Подношение", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Blood Offering / Кровавое Подношение»): module/sheets/tabs/body.mjs::setDeceased; module/combat/khorne-berserker.mjs::registerKhorneKill; module/combat/attack.mjs"
  },
  "elite.elitnyeArhetipy.berserkKhorna.forHeCaresNot": {
    label: "Кхорн награждает дарящих кровью — как врагов, так и последователей. Когда Берсерк страдает от Кровотечения,",
    source: "For He Cares Not / Ему Не Важно", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «For He Cares Not / Ему Не Важно»): module/rules/berserker-talents.mjs::meleeBaseBonus; module/rules/khorne-berserker.mjs::forHeCaresNotBonus; module/combat/khorne-berserker.mjs::payFuriousReaction; module/sheets/attack/dialog.mjs"
  },
  "elite.elitnyeArhetipy.berserkKhorna.paintItRed": {
    label: "Лезвия пропитаны жаждой крови. Рукопашное оружие R Dmg наносит Экстремальный Урон, если на любом кубике урона (даже отброшенном) выпало 8 в…",
    source: "Paint It Red / Окрась Всё в Красный", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Paint It Red / Окрась Всё в Красный»): module/combat/attack.mjs::rollExtremeDamage; module/combat/damage.mjs; module/combat/khorne-berserker.mjs::paintItRedBleeds"
  },
  "elite.elitnyeArhetipy.berserkKhorna.redStreak": {
    label: "Если вооружён рукопашным оружием, наносящим R Dmg, может свободным действием нанести себе 1 непоглощаемого R Dmg и покрыть клинки кровью.",
    source: "Red Streak / Красная Полоса", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Red Streak / Красная Полоса»): module/combat/khorne-berserker.mjs::useRedStreak"
  },
  "elite.elitnyeArhetipy.berserkKhorna.skullOffering": {
    label: "Череп достойного противника — лучшее подношение Кхорну. Убив в рукопашном бою вражеского командира, чемпиона,",
    source: "Skull Offering / Подношение Черепов", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Skull Offering / Подношение Черепов»): module/combat/khorne-berserker.mjs::registerKhorneKill; module/combat/attack.mjs; module/rules/khorne-berserker.mjs::skullOfferingBonus"
  },
  "elite.elitnyeArhetipy.berserkKhorna.temperedInBlood": {
    label: "Мощь кузницы Кровавого Бога пронизывает оружие сквозь покрывающую его кровь. Если рукопашное оружие R Dmg нанесло хотя бы 1 урона в этом бою…",
    source: "Tempered in Blood / Закалённое в Крови", reader: "module/rules/khorne-berserker.mjs (temperedRules, stripTemperedDestroy) + module/combat/khorne-berserker.mjs (temperedOnDamage, temperedGuardDestroy)"
  },
  // ── Элитные_архетипы\Броненосец — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.bronenosets.chaosGreatbow": {
    label: "Луки обычных смертных неспособны выдержать силу Броненосца. Получив в руки огромный металлический лук,",
    source: "Chaos Greatbow / Великий Лук Хаоса", reader: "module/rules/bronenosets-talents.mjs::bronenosetsWeaponBonus → combat/attack.mjs (кнопка useChaosGreatbow)"
  },
  "elite.elitnyeArhetipy.bronenosets.chosenFlame": {
    label: "Мощь Богов вливается в оружие Броненосца, манифестируясь на кромках лезвий как призрачное пламя.",
    source: "Chosen Flame / Избранное Пламя", reader: "module/rules/bronenosets-talents.mjs::chosenFlameOn/bronenosetsWeaponBonus → combat/attack.mjs (активация до конца боя/сцены)"
  },
  "elite.elitnyeArhetipy.bronenosets.divineShield": {
    label: "Сила Богов, струящаяся сквозь доспех, вливается в его щит. Экипировав щит, может концентрироваться на нём минуту и трансформировать его: щит…",
    source: "Divine Shield / Божественный Щит", reader: "module/combat/bronenosets-talents.mjs::useDivineShield (кнопка Таланта)"
  },
  "elite.elitnyeArhetipy.bronenosets.exaltedPlate": {
    label: "Порча в душе Броненосца проникает в его латы и укрепляет их. Может потратить Очко Бесчестия, чтобы до конца боя или сцены получить +½Cor.",
    source: "Exalted Plate / Возвышенные Латы", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Exalted Plate / Возвышенные Латы»): кнопка «Возвышенные Латы» на панели «Возможности сейчас» списывает 1 Очко Бесчестия и включает Талант до конца боя или сцены; пока включено, ко всем участкам тела прибавляется ½Cor.b (окр.▲) AP — Брон…"
  },
  "elite.elitnyeArhetipy.bronenosets.hedgehog": {
    label: "Узкие ломкие шипы вырастают из лат. Броня получает модификацию «Шипы», но наносимый шипами урон получает свойство Crippling (½Cor.b, окр.▲),",
    source: "Hedgehog / Дикобраз", reader: "module/combat/counter-attack.mjs (kind:counterAttack на Таланте) + rules/bronenosets-talents.mjs::hedgehogCrippling"
  },
  "elite.elitnyeArhetipy.bronenosets.potence": {
    label: "Мощь божественных лат позволяет использовать двуручное оружие одной рукой. Может использовать двуручное рукопашное оружие или одноручное рук…",
    source: "Potence / Могущество", reader: "module/rules/bronenosets-talents.mjs::potenceGripActive/potenceBalance → sheets/attack-dialog.mjs, apps/hud.mjs, sheets/attack/selection.mjs, combat/defense.mjs"
  },
  "elite.elitnyeArhetipy.bronenosets.riderOfChaos": {
    label: "Сила, дарованная Богами, вливается в его боевого зверя. Может потратить 8 часов, чтобы ритуально посвятить скакуна себе на службу — тот мути…",
    source: "Rider of Chaos / Всадник Хаоса", reader: "module/combat/bronenosets-talents.mjs::dedicateChaosSteed (кнопка Таланта)"
  },
  "elite.elitnyeArhetipy.bronenosets.sinEater": {
    label: "Могучие владыки Броненосцев черпают силу из душ тех, кого сразили на пути к славе. Когда Броненосец убивает другого чемпиона Хаоса,",
    source: "Sin Eater / Пожиратель Греха", reader: "module/combat/bronenosets-talents.mjs::useSinEater (кнопка Таланта)"
  },
  "elite.elitnyeArhetipy.bronenosets.sorcererSPlate": {
    label: "Латы Броненосцев, искушённых в колдовских практиках, отражаются в эмпиреях, защищая сами их души.",
    source: "Sorcerer's Plate / Латы Чародея", reader: "module/rules/bronenosets-talents.mjs::sorcerersPlateDeg → rules/kind-outcome.mjs; armor.apVsWarpFull на Таланте → combat/damage.mjs"
  },
  // ── Элитные_архетипы\Вампир — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.vampir.pactStage1": {
    label: "Укус получает свойства Precise и Razor Sharp, наносит жертве 3d10 урона в W и 2 Обескровливания, а Вампир получает 2 Жажды.",
    source: "Pact Stage 1 / Стадия Пакта 1", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Pact Stage 1 / Стадия Пакта 1»): максимум Жажды +3, лимит траты за Раунд +1 (из них как Очки Бесчестия +1); укус даёт 2 Жажды, 3d10 в W, 2 Обескровливания и тест W+10 на Ступор жертвы (кнопка Черты Жажда); перед решением пить видны Р…"
  },
  "elite.elitnyeArhetipy.vampir.pactStage2": {
    label: "Совершая укус, может потратить 1 Реакцию, чтобы нанести жертве ещё 1d10 урона в W и 1 Обескровливания, получая ещё 1 Жажды.",
    source: "Pact Stage 2 / Стадия Пакта 2", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Pact Stage 2 / Стадия Пакта 2»): максимум Жажды +3, лимит за Раунд +1; укус за Реакцию — ещё 1d10/1/1. Кнопка «Боевая форма» списывает 3 Жажды и включает +10 к S, T и A (со Стадии 3 — ещё +10 одной по выбору) и Трейты на Cor.b×10 мин…"
  },
  "elite.elitnyeArhetipy.vampir.pactStage3": {
    label: "Совершая укус, может потратить 1 Реакцию, чтобы нанести ещё 2d10 урона в W и 2 Обескровливания, получая ещё 2 Жажды. Выпивая жертву до дна,",
    source: "Pact Stage 3 / Стадия Пакта 3", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Pact Stage 3 / Стадия Пакта 3»): максимум Жажды +3, лимит за Раунд +1 (как Очки Бесчестия +1); укус за Реакцию — 2d10/2/2; 2 эффекта Испивания Души; Unnatural на ½Cor.b минут; в боевой форме ещё +10 к S, T или A по выбору (окно при в…"
  },
  "elite.elitnyeArhetipy.vampir.pactStage4": {
    label: "При укусе может потратить до 2 Реакций для увеличения урона в W и получения дополнительной Жажды.",
    source: "Pact Stage 4 / Стадия Пакта 4", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Pact Stage 4 / Стадия Пакта 4»): максимум Жажды +3, лимит за Раунд +1; Черта Daemonic (3); до 2 Реакций на укус; кровь от когтей боевой формы (без Ступора и Реакций); в боевой форме Daemonic Presence (10/10), Nimble (10), Deadly Natu…"
  },
  "elite.elitnyeArhetipy.vampir.pactStage5": {
    label: "Может пить кровь от любого рукопашного попадания клинковым оружием, а не только укусом (но это не вводит жертву в Ступор и нельзя тратить Ре…",
    source: "Pact Stage 5 / Стадия Пакта 5", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Pact Stage 5 / Стадия Пакта 5»): максимум Жажды +6, лимит траты за Раунд +1 (как Очки Бесчестия +1); кровь от клинкового оружия (без Ступора и Реакций); кнопки «Полудействие за 2 Жажды» и «Жажда вместо Реакции» (раз в Раунд); изгнани…"
  },
  // ── Элитные_архетипы\Варп_Кузнец — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.varpKuznets.cellOfShame": {
    label: "Особо строптивых демонов может обречь на позорную судьбу — быть источником энергии. Потратив 5 Ходов и тест For.Lore(Daemons)−20,",
    source: "Cell of Shame / Ячейка Позора", reader: "см. ability.cellOfShame (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.varpKuznets.empyreanWhip": {
    label: "Тёмные Механикум держат демонические машины на коротком поводке, в страхе перед эфирной пыткой.",
    source: "Empyrean Whip / Эмпирейная Плеть", reader: "см. ability.empyreanWhip (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.varpKuznets.forgeOfOne": {
    label: "Поле боя — его кузница. Полагаясь только на встроенные в тело инструменты, может в поле проводить ремонт и создание предметов и машин,",
    source: "Forge of One / Кузница Одного", reader: "см. ability.forgeOfOne (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.varpKuznets.runDown": {
    label: "По велению Кузнеца узы впиваются в дух заключённого демона, заставляя вложить частичку сущности в следующий рывок.",
    source: "Run Down / Загнать", reader: "см. ability.runDown (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.varpKuznets.sigilOfDominion": {
    label: "Может запечатлеть свой образ на железной печати и связать её с духом Сломленного демона.",
    source: "Sigil of Dominion / Печать Владычества", reader: "см. ability.sigilOfDominion (Sahara 1-54b9)"
  },
  // ── Элитные_архетипы\Ведьма — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.vedma.agonizingDance": {
    label: "Каждый раз, нанося непоглощённый урон Агонайзером, заставляет цель пройти тест T+10 или получить 1 урон в S, T, A и P.",
    source: "Agonizing Dance / Агонизирующий Танец", reader: ""
  },
  "elite.elitnyeArhetipy.vedma.bloodbride": {
    label: "Может входить в ярость и выходить из неё за Свободное действие, не получает штрафов от Ярости и свободно выбирает противников.",
    source: "Bloodbride / Кровавая Невеста", reader: ""
  },
  "elite.elitnyeArhetipy.vedma.hydrae": {
    label: "Вооружённый Перчаткой Гидры, может вонзать шипы внутрь себя: +1 к урону и пробитию перчатки за каждый шип,",
    source: "Hydrae / Гидрае", reader: ""
  },
  "elite.elitnyeArhetipy.vedma.powerDance": {
    label: "Разрушив вражеское оружие оружием со свойством Power Field, может тестом A+10 совершить атаку в руку противника,",
    source: "Power Dance / Силовой Танец", reader: ""
  },
  "elite.elitnyeArhetipy.vedma.shavingDance": {
    label: "Удерживая бритвоцеп в форме хлыста, может совершить Полную Атаку вокруг, центрируя на себе шаблон Blast,",
    source: "Shaving Dance / Бритвенный Танец", reader: ""
  },
  "elite.elitnyeArhetipy.vedma.yraqnae": {
    label: "Вооружённый Осколочной Сетью и Пронзателем, может за одну атаку атаковать обоими: сначала сетью, затем пронзателем.",
    source: "Yraqnae / Иракнае", reader: ""
  },
  // ── Элитные_архетипы\Ветеран_Долгой_Войны — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.veteranDolgoyVoyny.builderOfBridges": {
    label: "Может обращать (меняя местами десятки и единицы) броски на любые социальные взаимодействия с другими Хаоситами.",
    source: "Builder of Bridges / Строитель Мостов", reader: "module/rules/veteran-doubles.mjs::socialDouble → sheets/actor-sheet.mjs"
  },
  "elite.elitnyeArhetipy.veteranDolgoyVoyny.diabolist": {
    label: "В свой Ход может потратить Очко Бесчестия, чтобы до конца боя/сцены иметь возможность обращать (меняя местами десятки и единицы) броски на р…",
    source: "Diabolist / Дьяболист", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Diabolist / Дьяболист»): кнопка «Дьяболист» на панели «Возможности сейчас» списывает 1 Очко Бесчестия и включает Талант до конца боя или сцены (на листе — «ВКЛ до конца боя»); пока включено, в окне манифестации психосилы есть…"
  },
  "elite.elitnyeArhetipy.veteranDolgoyVoyny.hubReaver": {
    label: "В узких тоннелях улья, коридорах корабля или траншеях Имперской Гвардии чувствует себя как дома. В свой Ход может потратить Очко Бесчестия,",
    source: "Hub Reaver / Разоритель Хабов", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Hub Reaver / Разоритель Хабов»): кнопка «Разоритель Хабов» на панели «Возможности сейчас» списывает 1 Очко Бесчестия и включает Талант до конца боя или сцены; пока включено, обращение броска (десятки ↔ единицы) — строка «обратить циф…"
  },
  "elite.elitnyeArhetipy.veteranDolgoyVoyny.lordReaper": {
    label: "В свой Ход может потратить Очко Бесчестия, чтобы обращать (меняя местами десятки и единицы) любые броски на действия против рядовых противни…",
    source: "Lord Reaper / Лорд Жнец", reader: "module/rules/veteran-doubles.mjs::lordReaperDouble → combat/attack.mjs"
  },
  "elite.elitnyeArhetipy.veteranDolgoyVoyny.proselyte": {
    label: "Может обращать (меняя местами десятки и единицы) броски на любые социальные взаимодействия с Имперцами.",
    source: "Proselyte / Прозелит", reader: "module/rules/veteran-doubles.mjs::socialDouble → sheets/actor-sheet.mjs"
  },
  "elite.elitnyeArhetipy.veteranDolgoyVoyny.shadowStalker": {
    label: "В свой Ход может потратить Очко Бесчестия, чтобы до конца боя/сцены обращать (меняя местами десятки и единицы) броски на скрытность,",
    source: "Shadow Stalker / Крадущийся в Тенях", reader: "module/rules/veteran-doubles.mjs::shadowStalkerDice → combat/attack.mjs"
  },
  "elite.elitnyeArhetipy.veteranDolgoyVoyny.slayerOfChampions": {
    label: "В свой Ход может потратить Очко Бесчестия и отметить одного противника. До конца боя может обращать (меняя местами десятки и единицы) любые…",
    source: "Slayer of Champions / Убийца Чемпионов", reader: "module/rules/veteran-doubles.mjs::slayerDouble → combat/attack.mjs"
  },
  "elite.elitnyeArhetipy.veteranDolgoyVoyny.warSage": {
    label: "Может обращать (меняя местами десятки и единицы) броски на Знания для распознания способностей противников.",
    source: "War Sage / Боевой Мудрец", reader: "module/rules/veteran-doubles.mjs::warSageRules (источник astartesElite)"
  },
  // ── Элитные_архетипы\Виткис — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.vitkis.battleSage": {
    label: "Преимущество на Common Lore (War) механизировано (wdbc-u0by, kind:\"reroll\"/keepBest, skillKey:commonLore) — специализация в отборе не участвует (resolve-test.mjs, тот же компромисс, что у всех групповых записей): срабатывает на любой Common Lore, не только War",
    source: "Battle Sage / Мудрец Битвы",
    reader: "module/rules/item-rules.mjs (kind:\"reroll\" → rollMode-правило общего реестра)"
  },
  "elite.elitnyeArhetipy.vitkis.bloodFeud": {
    label: "Гнев и мудрость сочетаются в его душе, открывая разум к ещё большим тайнам битвы. Когда использует War Seer против Ненавистного врага,",
    source: "Blood Feud / Кровная Вражда", reader: "module/rules/vitkis-talents.mjs::bloodFeudPersistent (Провидец до конца боя) → combat/vitkis.mjs::useWarSeer"
  },
  "elite.elitnyeArhetipy.vitkis.bookOfBattle": {
    label: "Может читать движения врага как раскрытую книгу. Когда использует War Seer для усиления урона или попадания своих рукопашных атак,",
    source: "Book of Battle / Книга Битвы", reader: "module/rules/vitkis-talents.mjs::vitkisRules (−3×Успехи цели на атаки по Виткису) + combat/vitkis.mjs::useWarSeer (+1 Реакция только на Парирование атак цели — метка module/combat/action-economy.mjs::PARRY_ONLY_REACTION_FLAG, тратит module/combat/defense.mjs::_performParry; Sahara 586-961c)"
  },
  "elite.elitnyeArhetipy.vitkis.brothersAtArms": {
    label: "Когда Виткис берёт на себя основную ответственность в битве, Бог Крови вознаграждает его смелость дополнительным прозрением.",
    source: "Brothers at Arms / Братья по Оружию", reader: "module/combat/vitkis.mjs::distributeWarSeer (Приказы вдобавок к эффекту)"
  },
  "elite.elitnyeArhetipy.vitkis.harderTheyFall": {
    label: "Зная слабые и сильные места противника, использует его размер и вес против него. Когда использует Трейт War Seer против цели Размером больше…",
    source: "Harder They Fall / Тем Больнее Им Падать", reader: "module/rules/vitkis-talents.mjs::harderTheyFallDeg (Успехи ×Размер)"
  },
  "elite.elitnyeArhetipy.vitkis.splitVision": {
    label: "Может концентрировать своё видение на нескольких врагах или нескольких аспектах боевого стиля одного противника.",
    source: "Split Vision / Разделённое Видение", reader: "module/rules/vitkis-talents.mjs::warSeerMaxSplits → combat/vitkis.mjs::distributeWarSeer"
  },
  "elite.elitnyeArhetipy.vitkis.witchslayer": {
    label: "Комбинируя полученную от Кхорна мудрость и свои знания о ведьмах, может направлять как свой клинок, так и чужие,",
    source: "Witchslayer / Убийца Ведьм", reader: "module/combat/vitkis.mjs::useWitchslayer → rules/vitkis-talents.mjs::witchslayerArmed → combat/attack.mjs (Sanctified)"
  },
  // ── Элитные_архетипы\Воин_Ноты — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.voinNoty.aria": {
    label: "Рассекая воздух элегантными дугами, клинки издают божественную музыку. Вооружённый клинковым оружием с Балансом не ниже 0,",
    source: "Aria / Ария", reader: "module/combat/battle-music.mjs::useAria (кнопка Таланта) → метка hearingMusic (rules/battle-music.mjs)"
  },
  "elite.elitnyeArhetipy.voinNoty.crescendo": {
    label: "Врываясь в рукопашную, сеет смерть стремительными сериями атак. Может совершать Быструю Атаку или Молниеносную Атаку с каждой руки в Ход,",
    source: "Crescendo / Крещендо", reader: "module/rules/note-warrior-talents.mjs::crescendoAimedHits → combat/attack.mjs locForHit"
  },
  "elite.elitnyeArhetipy.voinNoty.finale": {
    label: "Шок и ужас на лицах врагов питает его тщеславие. Убив или парализовав рукопашной или метательной атакой вражеского чемпиона,",
    source: "Finale / Финале", reader: "module/combat/note-warrior.mjs::useFinale (кнопка Таланта)"
  },
  "elite.elitnyeArhetipy.voinNoty.leitmotif": {
    label: "Когда чует на себе внимание враждебного чемпиона, Тёмный Принц ниспосылает ему мелодию, раскрывающую секреты противника.",
    source: "Leitmotif / Лейтмотив", reader: "module/combat/note-warrior.mjs::useLeitmotif (кнопка Таланта)"
  },
  "elite.elitnyeArhetipy.voinNoty.overture": {
    label: "Порченая душа всегда настроена на мелодии, льющиеся сквозь Шесть Кругов Искушения. Может потратить Очко Бесчестия,",
    source: "Overture / Увертюра", reader: "module/combat/battle-music.mjs::useOverture (кнопка, 1 Очко Бесчестия) → метка hearingMusic"
  },
  "elite.elitnyeArhetipy.voinNoty.symphony": {
    label: "Под божественную гармонию музыки клинки поражают врагов со сверхъестественной точностью.",
    source: "Symphony / Симфония", reader: "module/rules/battle-music.mjs::musicDeg/symphonyProps → combat/attack.mjs (Felling и Precise при музыке 6+)"
  },
  "elite.elitnyeArhetipy.voinNoty.waltz": {
    label: "Лёгкими танцующими движениями обходит телохранителей и свиту, добираясь напрямую к цели.",
    source: "Waltz / Вальс", reader: "module/rules/note-warrior-talents.mjs::waltzContestOptions → combat/techniques.mjs (Напролом) → combat/bulldoze.mjs::resolveWaltzSuccess"
  },
  // ── Элитные_архетипы\Ворон — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.voron.acupuncture": {
    label: "Точечным иглоукалыванием тонко настраивает механику своего тела и рунических узоров в нём. Может за полудействие поменять текущую Стойку,",
    source: "Acupuncture / Акупунктура", reader: "module/rules/raven-talents.mjs::maxRavenStances → combat/raven.mjs::chooseRavenStance"
  },
  "elite.elitnyeArhetipy.voron.flowReader": {
    label: "Сквозь биения своей порченной души Ворон более чутко ощущает потоки судьбы. Получает 2 бонусных Очка Бесчестия вместо 1 каждый Ход от Трейта…",
    source: "Flow Reader / Чтец Течения", reader: "запись Конструктора resourcePool (+1 к пополнению bladesOfFate) → combat/raven.mjs::processBladesOfFateTurnStart"
  },
  "elite.elitnyeArhetipy.voron.hiddenPatterns": {
    label: "Совершенствует сокрытие рунических узоров, дарующих ему силу, скрывая их даже от чувств Одарённых.",
    source: "Hidden Patterns / Скрытые Узоры", reader: "module/rules/raven-talents.mjs::hiddenPatternsRules (источник ravenHiddenPatterns, вид critSuccessOnly) → rules/kind-outcome.mjs"
  },
  "elite.elitnyeArhetipy.voron.leverage": {
    label: "Техники Ворона позволяют полагаться на навык в приёмах, что требуют грубой силы. Может использовать WS вместо S и Deceive вместо Athletics в…",
    source: "Leverage / Рычаг", reader: "module/rules/raven-talents.mjs::ravenContestOptions/ravenResistOptions → combat/techniques.mjs, combat/opposed-contest.mjs"
  },
  "elite.elitnyeArhetipy.voron.passBy": {
    label: "Уходя из-под атаки, умелым манёвром заставляет врага сделать пару лишних шагов и зайти ему за спину. Избегая рукопашной атаки на 5+ Успехов,",
    source: "Pass By / Пропустить", reader: "module/combat/raven.mjs::usePassBy (кнопка) + rules/raven-talents.mjs::ravenEvasionNotes (строка защиты)"
  },
  "elite.elitnyeArhetipy.voron.redirectBlow": {
    label: "Противники в рукопашной с Вороном должны опасаться не только его, но и друг друга. Когда Ворон связан в рукопашной,",
    source: "Redirect Blow / Перенаправить Удар", reader: "module/combat/raven.mjs::useRedirectBlow (кнопка, раз в Раунд)"
  },
  "elite.elitnyeArhetipy.voron.trip": {
    label: "Выбивая врага из баланса выпад за выпадом, Ворон опрокидывает его наземь. Когда побеждает в любом атакующем встречном тесте WS на 5+ Успехов…",
    source: "Trip / Подножка", reader: "module/rules/raven-talents.mjs::tripApplies → combat/raven.mjs::tripAfterContest ← combat/opposed-contest.mjs::runContestOutcome"
  },
  "elite.elitnyeArhetipy.voron.twinFate": {
    label: "Постигает ещё более продвинутые техники контроля судьбы своих клинков. Когда тратит Очко Бесчестия для переброса теста WS и результат перебр…",
    source: "Twin Fate / Двойная Судьба", reader: "module/rules/twin-fate.mjs (twinFateApplies/twinFateWorse) ← module/hooks.mjs (переброс атаки за Очко: opts.twinFate) ← module/combat/attack.mjs (исходный бросок остаётся, Очко возвращается)"
  },
  // ── Элитные_архетипы\Герольд — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.gerold.ancient": {
    label: "Удостаивается чести нести в бой знамя или икону банды. Знамя должно включать геральдику банды, икона — религиозную иконографию.",
    source: "Ancient / Древний", reader: "module/combat/gerold-talents.mjs::ancientAfterBanner (из combat/living-banner.mjs) и ancientBannerLost; −10 — rules/astartes-elite-rules.mjs (источник astartesElite)"
  },
  "elite.elitnyeArhetipy.gerold.greaterHerald": {
    label: "Одним лишь представлением способен возвысить кого-то в глазах слушателей, укрепив его авторитет и репутацию.",
    source: "Greater Herald / Высший Герольд", reader: "module/combat/gerold-talents.mjs::useGreaterHerald → дар herald, rules/astartes-elite-common.mjs::boonRules (источник astartesElite)"
  },
  "elite.elitnyeArhetipy.gerold.standYourGround": {
    label: "Установив стяг на позицию, провозглашает владычество банды над этим местом. За полудействие может установить знамя/икону на позиции,",
    source: "Stand Your Ground / Ни Шагу Назад", reader: "module/rules/gerold-talents.mjs::standYourGroundRules (источник astartesElite); кнопка combat/gerold-talents.mjs::useStandYourGround"
  },
  "elite.elitnyeArhetipy.gerold.tipOfTheSpear": {
    label: "На острие атаки вдохновляет боевых братьев личным примером. Попав по противнику хотя бы одной атакой ближнего боя,",
    source: "Tip Of The Spear / Острие Копья",
    reader: "module/rules/tip-of-spear.mjs (источник правил «tipOfSpear» в rules/sources.mjs, ограничитель раз в Раунд) + module/combat/tip-of-spear.mjs — кнопка Charm+0 на карточке рукопашного попадания (attack.mjs → attack-card.mjs, hooks.mjs .wh-tip-of-spear-btn), флаг соратникам в той же рукопашной; переброс атаки — радиокнопкой в окне атаки, Парирования — кнопкой на карточке проваленной защиты"
  },
  "elite.elitnyeArhetipy.gerold.villainousHonour": {
    label: "Может выжать из побед наибольшее влияние на соратников. Убив вражеского чемпиона, знаменосца или лорда (убив,",
    source: "Villainous Honour / Честь Злодеев", reader: "module/combat/gerold-talents.mjs::useVillainousHonour → дар morale, rules/astartes-elite-common.mjs::boonRules"
  },
  // ── Элитные_архетипы\Гладиатор — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.gladiator.bestiarius": {
    label: "Обучен сражаться со зверями, ксеносами или демонами, не использующими оружие. Получает удвоенный бонус от Момента на атаки по противникам и…",
    source: "Bestiarius / Бестиарий", reader: "module/rules/gladiator-arena.mjs::gladiatorRules (атака) + rules/duelist-evasion.mjs (Избегания)"
  },
  "elite.elitnyeArhetipy.gladiator.dimacherus": {
    label: "Сражается в агрессивном стиле, используя оружие в каждой руке. Если вооружён хотя бы двумя рукопашными оружиями,",
    source: "Dimacherus / Димахер", reader: "module/rules/gladiator-talents.mjs::dimacherusBonus → combat/attack.mjs flatBonus; rules/dual-wield-talents.mjs::dimacherusSolo (Таланты Два Оружия с одним оружием) → combat/defense.mjs"
  },
  "elite.elitnyeArhetipy.gladiator.malearius": {
    label: "Сражается метеоритным молотом, танцуя на его реактивных струях как артист. Вооружённый метеоритным молотом и не нося броню прочнее AP4 ни на…",
    source: "Malearius / Малеарий", reader: ""
  },
  "elite.elitnyeArhetipy.gladiator.militarius": {
    label: "Сражается в оборонительной позиции, используя копьё или винтовку со штыком, изображая имперского гвардейца.",
    source: "Militarius / Милитарий", reader: "module/combat/gladiator.mjs::useMilitarius (кнопка Таланта)"
  },
  "elite.elitnyeArhetipy.gladiator.retiarius": {
    label: "Сражается с расстояния, изматывая врагов оружием на цепях. Присоединив метательное или одноручное рукопашное оружие к броне на своей руке це…",
    source: "Retiarius / Ретиарий", reader: "module/sheets/attack-dialog.mjs (WS для метательного) + combat/gladiator.mjs::useRetiariusReturn"
  },
  "elite.elitnyeArhetipy.gladiator.secutorius": {
    label: "Полагается на свой щит, чтобы сблизиться с противником. Вооружённый щитом и рукопашным оружием с Rng не более 3,",
    source: "Secutorius / Секуторий", reader: "module/rules/gladiator-arena.mjs::secutoriusParryExtra/secutoriusPinOffered/secutorPinOf → rules/duelist-evasion.mjs → combat/defense.mjs; combat/gladiator.mjs::pinWithShield/secutorPinRefusal/useSecutorius"
  },
  // ── Элитные_архетипы\Дикий_Псайкер — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.dikiyPsayker.chainsOfAlacrity": {
    label: "Фокусируя волю на движительных рунах Цепей, перемещается с пугающей скоростью. В начале своего Хода, сразу после регенерации Щита,",
    source: "Chains of Alacrity / Цепи Стремительности", reader: "module/combat/wild-psyker.mjs::useChainsOfAlacrity (кнопка); rules/wild-psyker-talents.mjs::applyAlacritySkills/alacrityFlightSpd → rules/character.mjs, character/movement.mjs"
  },
  "elite.elitnyeArhetipy.dikiyPsayker.chainScars": {
    label: "Воспалённая плоть вокруг соединений Порванных Цепей укреплена порчей. Когда получает урон в Характеристики от Трейтов и Талантов этого Архет…",
    source: "Chain Scars / Шрамы Цепей", reader: "module/combat/wild-psyker.mjs::chainSelfDamage (тест Cor+10 на урон в Характеристики от архетипа)"
  },
  "elite.elitnyeArhetipy.dikiyPsayker.deathEater": {
    label: "Порванные Цепи собирают эхо психической энергии от смерти. Если с начала его предыдущего Хода в пределах Cor м умер хотя бы один разумный пе…",
    source: "Death Eater / Пожиратель Смерти", reader: "module/combat/wild-psyker.mjs::useDeathEater (кнопка Таланта)"
  },
  "elite.elitnyeArhetipy.dikiyPsayker.heartFire": {
    label: "Может перегрузить Цепи, выжав из себя дополнительную психическую силу ценой ускоренного отторжения.",
    source: "Heart Fire / Пламя Сердца", reader: "module/combat/wild-psyker.mjs::useHeartFire → combat/psyker-elite-hooks.mjs::eliteManifestEpr"
  },
  "elite.elitnyeArhetipy.dikiyPsayker.powerOverwhelming": {
    label: "Высвобождая всю накопленную энергию Цепей, обрушивает психическую мощь апокалиптической силы. Если Щит имеет полный запас Ран,",
    source: "Power Overwhelming / Мощь Переполняет", reader: "module/combat/wild-psyker.mjs::usePowerOverwhelming → combat/psyker-elite-hooks.mjs::eliteManifestEpr/eliteExtraPeril"
  },
  "elite.elitnyeArhetipy.dikiyPsayker.residualAbsorption": {
    label: "Учится втягивать в щит остаточные энергии развеянных психосил. Когда в пределах W.b м от него развеивается поддерживаемая психосила,",
    source: "Residual Absorption / Остаточное Поглощение", reader: "module/combat/wild-psyker.mjs::onPsyPowerPreUpdate (хук preUpdateItem, warhammer-dbc.mjs)"
  },
  "elite.elitnyeArhetipy.dikiyPsayker.witheringCharge": {
    label: "Убийственное касание Цепей иссушает искру жизни, чтобы быстро восстановить заряд Щита. В любой момент, даже вне своего Хода,",
    source: "Withering Charge / Иссушающий Заряд", reader: "module/combat/wild-psyker.mjs::useWitheringCharge → chainShieldIntercept (AP и W.b ×2)"
  },
  // ── Элитные_архетипы\Длань_Архонта — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.dlanArhonta.archsybarite": {
    label: "За каждые 10 слаженности отряда поверх 0 получает Unnatural F (+1) на все тесты командования своим отрядом.",
    source: "Archsybarite / Архисибарит", reader: ""
  },
  "elite.elitnyeArhetipy.dlanArhonta.crimsonDuellist": {
    label: "Вооружённый хотя бы в одной руке бритвоцепом и находясь в рукопашной с 1-2 существами, может за одну реакцию объявить «Багряный Караул».",
    source: "Crimson Duellist / Багряный Дуэлянт", reader: ""
  },
  "elite.elitnyeArhetipy.dlanArhonta.discipleOfYaelindra": {
    label: "Перед боем может пройти тест I+10 и за каждый успех увеличить или дать одному союзнику свойства Felling и Toxic одного оружия на +1,",
    source: "Disciple of Yaelindra / Ученик Яэлиндры", reader: ""
  },
  "elite.elitnyeArhetipy.dlanArhonta.elixicant": {
    label: "Все члены отряда под его руководством получают иммунитет к обычным болезням и +20 на сопротивление остальным.",
    source: "Elixicant / Элексикант", reader: ""
  },
  "elite.elitnyeArhetipy.dlanArhonta.flayer": {
    label: "Всё рукопашное оружие в его руках получает Extreme (8/−1) и Felling (2/+2). Нанося любой экстремальный R урон, увеличивает его на WS.b.",
    source: "Flayer / Свежеватель", reader: ""
  },
  "elite.elitnyeArhetipy.dlanArhonta.kabaliteAgent": {
    label: "Считается имеющим на +1d5 успехов больше в расчёте бонусов от командования Архисибарита. Провалив тест,",
    source: "Kabalite Agent / Агент Кабалит", reader: ""
  },
  "elite.elitnyeArhetipy.dlanArhonta.kabaliteGunner": {
    label: "Удерживая любое друкхарийское оружие типа Длинная Винтовка или Тяжёлое, получает Auto-Stabilized,",
    source: "Kabalite Gunner / Кабалитский Стрелок", reader: ""
  },
  "elite.elitnyeArhetipy.dlanArhonta.skysplinterAssassin": {
    label: "Вооружённый любым осколочным оружием, увеличивает его дальность стрельбы на +20, а темносветовым — на +10.",
    source: "Skysplinter Assassin / Ассасин Клана «Осколок Неба»", reader: ""
  },
  // ── Элитные_архетипы\Житель_Бездны — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.zhitelBezdny.darkFlesh": {
    label: "Автоматически преуспевает в тестах Stealth в местах с уровнем света Тьма. Атакованный оружием со свойством Sanctified,",
    source: "Dark Flesh / Тёмная Плоть", reader: ""
  },
  "elite.elitnyeArhetipy.zhitelBezdny.darkHand": {
    label: "Может использовать Daemonic вместо S.b в расчёте рукопашных атак (модифицируется свойством Mighty и прочими). Добавляет +Dmg,",
    source: "Dark Hand / Тёмная Длань", reader: ""
  },
  "elite.elitnyeArhetipy.zhitelBezdny.doomRunes": {
    label: "Потратив 8 часов на нанесение зелёных рун, делает снаряжение способным находиться в теневом измерении, если его несёт Мандрагора.",
    source: "Doom Runes / Губительные Руны", reader: ""
  },
  "elite.elitnyeArhetipy.zhitelBezdny.heraldOfDarkness": {
    label: "Может получать очки для Губительных способностей даже от противников, убитых губительными способностями.",
    source: "Herald of Darkness / Герольд Тьмы", reader: ""
  },
  "elite.elitnyeArhetipy.zhitelBezdny.hungryDarkness": {
    label: "Все рукопашные атаки получают Corrosive (3/+1) и Crippling (3/+1), а стрелковые на боевой дистанции или в упор — Corrosive (+1) и Crippling…",
    source: "Hungry Darkness / Голодная Тьма", reader: ""
  },
  "elite.elitnyeArhetipy.zhitelBezdny.theHandsOfDeath": {
    label: "Убив противника, обладающего усталостью, получает Multiple Arms (+1) и увеличивает Daemonic (+1). Бонусы складываются до 6 раз,",
    source: "The Hands of Death / Руки Несмерти", reader: ""
  },
  // ── Элитные_архетипы\Иерарх — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.ierarh.aTrainedEye": {
    label: "Снижает редкость любых услуг по поиску профессиональных воинов и наёмников на 1. Снижает требования для получения миньона на один этап для в…",
    source: "A Trained Eye / Наметанный Глаз", reader: ""
  },
  "elite.elitnyeArhetipy.ierarh.convincingArgument": {
    label: "Может потратить 10 Очков Боли и добавить к любому тесту F успехи, равные значению его Unnatural (F).",
    source: "Convincing Argument / Убедительный Аргумент", reader: ""
  },
  "elite.elitnyeArhetipy.ierarh.pleaseAtAnyCost": {
    label: "Если Архонт просит или требует реквизировать что-то до R4, Иерарх может начать особое задание по поиску этого предмета и гарантированно выйд…",
    source: "Please At Any Cost! / Угодить Любой Ценой!", reader: ""
  },
  "elite.elitnyeArhetipy.ierarh.sophisticatedSpeech": {
    label: "Получает бонус к тестам F, равный разнице F между ним и собеседником в свою пользу. Если F противника больше, бонуса нет.",
    source: "Sophisticated Speech / Утончённая Речь", reader: ""
  },
  "elite.elitnyeArhetipy.ierarh.theContractNetwork": {
    label: "Получает доступ к любым ресурсам до R2 и любому снаряжению до R1 через свою сеть контрактов, которая заполняет траты сама.",
    source: "The Contract Network / Сеть Контрактов", reader: ""
  },
  "elite.elitnyeArhetipy.ierarh.whateverYouWant": {
    label: "Когда Архонт требует пройти тест на реквизицию для удовлетворения своих нужд, персонаж получает бонус F.b×2 + Inf.b Архонта на этот тест.",
    source: "Whatever You Want / Что Захотите",
    reader: "module/rules/requisition-talents.mjs::requisitionTalentRules (reader: читает по ИМЕНИ Таланта, не по этому capabilityKey) — в окне «Достать снаряжение» (module/apps/requisition.mjs) поле «Inf.b Архонта»: число введено → автоматически +F.b×2 (бонус Fel с листа персонажа) + это число на тест Реквизиции; поле пусто — реквизиция не по требованию Архонта, бонуса нет. Токен-Архонт не нужен (решение владельца 26.10.2026)."
  },
  // ── Элитные_архетипы\Иерофант — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.ierofant.bloodOfMartyrs": {
    label: "Верные последователи готовы отдать за него жизнь. Когда находится в Орде, созданной Трейтом Великий Агитатор,",
    source: "Blood of Martyrs / Кровь Мучеников", reader: "module/rules/hierophant-talents.mjs bloodOfMartyrsNote — строка карточки атаки (combat/attack.mjs)"
  },
  "elite.elitnyeArhetipy.ierofant.hail": {
    label: "Даже обычные булыжники становятся смертельным оружием, когда их метает толпа. Орды под Командным Присутствием могут отказываться от части ст…",
    source: "Hail / Град", reader: "module/combat/hierophant.mjs useHail (кнопка Таланта)"
  },
  "elite.elitnyeArhetipy.ierofant.livingTide": {
    label: "Фанатичные орды сметают стены и укрепления и порой переворачивают танки. Может использовать доп. детальную команду (2 Успеха),",
    source: "Living Tide / Живая Волна", reader: "module/combat/hierophant.mjs useLivingTide (кнопка Таланта)"
  },
  "elite.elitnyeArhetipy.ierofant.mobJustice": {
    label: "Ненависть, взращённая в душах, даёт плоды, когда они проливают кровь угнетателей. Когда Орда под его командованием имеет Талант Hatred и уби…",
    source: "Mob Justice / Правосудие Толпы", reader: "module/combat/hierophant.mjs useMobJustice (кнопка Таланта)"
  },
  "elite.elitnyeArhetipy.ierofant.profaneCardinal": {
    label: "По мере совращения паствы его власть над их душами крепнет. Получает бонус к тестам командования и взаимодействия с паствой Хаосопоклонников…",
    source: "Profane Cardinal / Нечестивый Кардинал", reader: "packs-src Profane Cardinal: testMod formula ceil(infv/2) → rules/item-rules.mjs"
  },
  "elite.elitnyeArhetipy.ierofant.zealousMasses": {
    label: "Заведённые проповедями орды бросаются на врагов, невзирая на опасность. Может потратить Очко Бесчестия,",
    source: "Zealous Masses / Фанатичные Толпы", reader: "module/combat/hierophant.mjs useZealousMasses (кнопка Таланта)"
  },
  // ── Элитные_архетипы\Избиратель_Плоти — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.izbiratelPloti.anyHandsAnyKind": {
    label: "Может использовать для ритуалов бионические и металлические руки. Отсекая кому-либо физическую (не энергетическую) руку во время битвы,",
    source: "Any Hands... Any Kind! / Любые Руки… Любые!", reader: ""
  },
  "elite.elitnyeArhetipy.izbiratelPloti.devouringOfLife": {
    label: "Когда в радиусе 25 метров кто-то получает критический эффект R, персонаж может пройти тест W+20 и при успехе нанести противнику непоглощаемы…",
    source: "Devouring of Life / Поглощение Жизни", reader: ""
  },
  "elite.elitnyeArhetipy.izbiratelPloti.dissection": {
    label: "Получает приём «Рассечение» (база: Обычная Атака, Полная Атака, Натиск; оружие: меч в двуручном хвате).",
    source: "Dissection / Рассечение", reader: ""
  },
  "elite.elitnyeArhetipy.izbiratelPloti.fieryWounds": {
    label: "Рукопашные атаки получают свойство Flame (1d10+I.b). Это пламя не подчиняется законам физики: горит под водой,",
    source: "Fiery Wounds / Огненные Раны", reader: ""
  },
  "elite.elitnyeArhetipy.izbiratelPloti.rottingLife": {
    label: "Нанося непоглощённый урон, также наносит противнику гангрену, если это возможно. Провалив тест от Огненной Раны,",
    source: "Rotting Life / Гниющая Жизнь", reader: ""
  },
  "elite.elitnyeArhetipy.izbiratelPloti.theCursedHand": {
    label: "Может модифицировать ритуал, используя руки Best.Q своих жертв. Одна рука даёт на выбор: считаться ассистентом-ритуалистом со всеми нужными…",
    source: "The Cursed Hand / Проклятая Рука", reader: ""
  },
  // ── Элитные_архетипы\Инзорцист — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.inzortsist.blackHand": {
    label: "Касание открывает демонам путь к душе врага. Касаясь другого персонажа, может провести Инзорцизм,",
    source: "Black Hand / Чёрная Рука", reader: "module/combat/insorcist.mjs::useBlackHand (кнопка Таланта / режим Инзорцизма; possessionStep + apps/possession-attack.mjs::possessHost)"
  },
  "elite.elitnyeArhetipy.inzortsist.daemonicLevy": {
    label: "Призыв могучего демона открывает путь для его свиты. Призывая Инзорцизмом демона с Inf 31+,",
    source: "Daemonic Levy / Демоническое Ополчение", reader: "module/combat/insorcist.mjs::useInsorcism (свита до Inf.b, rules/insorcist-talents.mjs::levyMax)"
  },
  "elite.elitnyeArhetipy.inzortsist.fleetingPossession": {
    label: "Проводя Инзорцизм, может вместо призыва в Истинной Форме вселить демона в оружие в руках или машину, которой касается.",
    source: "Fleeting Possession / Мимолётная Одержимость", reader: "module/combat/insorcist.mjs::useInsorcism → fleetingIntoWeapon / processInsorcistTurnStart"
  },
  // ── Элитные_архетипы\Инкуб — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.inkub.coldFace": {
    label: "Увеличивает снижение рейтинга страха всех существ до −2, включая демонов. Не распространяется на Высших Демонов.",
    source: "Cold Face / Холодное Лицо", reader: ""
  },
  "elite.elitnyeArhetipy.inkub.discipleTormentor": {
    label: "Когда противник, чей Inf ниже Inf персонажа, начинает свой ход в рукопашном бою с Инкубом, он проходит тест против страха персонажа.",
    source: "Disciple Tormentor / Ученик Мучителя", reader: ""
  },
  "elite.elitnyeArhetipy.inkub.klaivex": {
    label: "Может использовать WS в тестах командования остальными Инкубами и помогать в обучении искусству Инкубов, снижая цену архетипа Инкуб вдвое. Половина WS-командования НЕ смоделирована (эффект по условию/триггеру, не безусловный testMod — см. notes Таланта); обучение — курс Обучения в Мастерской Крафта с целью «Искусство Инкубов» (появляется только у учителя-Клэйвекса, module/constants/training.mjs::buildTeachableTargets), при успехе финального теста даёт скидку вдвое на покупку архетипа Инкуб (module/apps/elite-buy.mjs::eliteCostFor).",
    source: "Klaivex / Клэйвекс",
    reader: "module/rules/training.mjs::grantEliteDiscount/consumeEliteDiscount, module/apps/elite-buy.mjs::eliteCostFor, module/constants/training.mjs::buildTeachableTargets"
  },
  "elite.elitnyeArhetipy.inkub.letSFinishItFaster": {
    label: "В начале битвы может отказаться от всех Очков Боли и не получать их в течение всей битвы, взамен получив +WS.",
    source: "Let's Finish It Faster / Закончим Быстрее", reader: ""
  },
  "elite.elitnyeArhetipy.inkub.swordDuel": {
    label: "Находясь в рукопашной схватке, получает неперегружаемый колдовской щит-дефлектор, равный A.b×3, срабатывающий против всех стрелковых атак,",
    source: "Sword Duel / Дуэль Мечей", reader: ""
  },
  "elite.elitnyeArhetipy.inkub.theTeachingsOfArhra": {
    label: "Получает Путь Жалящих Скорпионов на уровне Мастер — а точнее, только его бонусы.",
    source: "The Teachings of Arhra / Учения Архры", reader: ""
  },
  // ── Элитные_архетипы\Кенетаи — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.kenetai.bladesOfBrotherhood": {
    label: "Мистическая сила клинков перетекает в клинки братьев по оружию. Манифестируя Психический Клинок на своё оружие,",
    source: "Blades of Brotherhood / Клинки Братства", reader: "module/combat/psyker-elite-hooks.mjs::eliteManifestAfter (метка союзников) → rules/kenetai-talents.mjs::brotherhoodBuffsFor → combat/weapon-mods.mjs; brotherhoodSustainCost → rules/character.mjs"
  },
  "elite.elitnyeArhetipy.kenetai.focusedStorm": {
    label: "Заклинания с лезвия Оккультного Клинка фокусируют мощь в точку. При использовании Оккультного Клинка для манифестации Психического Шторма ил…",
    source: "Focused Storm / Фокусированный Шторм", reader: "module/rules/kenetai-talents.mjs::occultShotShape → combat/psyker-elite-hooks.mjs::eliteShotShape → sheets/tabs/psychic.mjs (урон психосилы)"
  },
  "elite.elitnyeArhetipy.kenetai.soulThrust": {
    label: "Клинок пробивает не только плоть, но и психическую защиту. Если попадает приёмом Выпад и использует Оккультный Клинок для манифестации психо…",
    source: "Soul Thrust / Выпад Души", reader: "module/combat/kenetai.mjs::thrustDegFromMessage/useOccultBlade (Успехи с карточки атаки) → combat/psyker-elite-hooks.mjs::eliteManifestRoll"
  },
  "elite.elitnyeArhetipy.kenetai.spellBreaker": {
    label: "Клинок разрубает нити заклинаний, опутывающих цель. При использовании Оккультного Клинка может вместо манифестации пройти психотест W+0 vs W…",
    source: "Spell Breaker / Разрушитель Чар", reader: "module/combat/kenetai.mjs::useOccultBlade → spellBreaker (встречный W, снятие эффекта)"
  },
  "elite.elitnyeArhetipy.kenetai.wayOfTwoBlades": {
    label: "Подобно Кенетаи Ордена Шакала, идёт в бой с двумя Психосиловыми клинками. Может применять Оккультный Клинок два раза в Раунд,",
    source: "Way of Two Blades / Путь Двух Клинков", reader: "module/rules/kenetai-talents.mjs::occultBladeAllowed / soulBurnBlockedByOccultBlade"
  },
  "elite.elitnyeArhetipy.kenetai.wideBerth": {
    label: "Незримые нити, связывающие сознания, поддерживают связь на большем расстоянии. Удваивает радиус действия Трейта Общее Сознание.",
    source: "Wide Berth / Пространство для Маневра", reader: "module/rules/kenetai-talents.mjs::sharedMindRange (×2)"
  },
  // ── Элитные_архетипы\Когитор — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.kogitor.cogitorPactStage1": {
    label: "Продолжает трансформироваться в конструкта: кровеносная и нервная системы превращаются в сети металлических трубок и проводов,",
    source: "Cogitor Pact Stage 1 / Стадия Пакта 1 (Когитор)", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Cogitor Pact Stage 1 / Стадия Пакта 1 (Когитор)»): максимум Очков Вдохновения +1; Машина (1); кнопка «Ускорение мысли» раз в Ход списывает очко, даёт +1 ОД и ставит штраф Стадии на действия до конца Хода (сам, в бросках); Haywire без Sanctified не дей…"
  },
  "elite.elitnyeArhetipy.kogitor.cogitorPactStage2": {
    label: "Трансформация расширяется: кости становятся металлическими, мышцы превращаются в пучки ЭФМ или гидравлики,",
    source: "Cogitor Pact Stage 2 / Стадия Пакта 2 (Когитор)", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Cogitor Pact Stage 2 / Стадия Пакта 2 (Когитор)»): максимум Очков Вдохновения +1; Машина (всего 2); вес ношения, подъёма и толкания ×2. Кнопка «Смерть в поле зрения» раз в Раунд: Реакция (на Стадии 5 — без неё) и Logic+0, при Успехе Вдохновение восста…"
  },
  "elite.elitnyeArhetipy.kogitor.cogitorPactStage3": {
    label: "Последние остатки плоти обращаются в машинную форму: кожа превращается в металлическую ткань, глаза — в кристаллические сенсоры,",
    source: "Cogitor Pact Stage 3 / Стадия Пакта 3 (Когитор)", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Cogitor Pact Stage 3 / Стадия Пакта 3 (Когитор)»): максимум Очков Вдохновения +1, восстановление — 2 очка; Машина (всего 3); иммунитет к Кровотечению и Обескровливанию; непоглощённый R, I или X Dmg — карточка «Пламя из раны» с кнопками урона по всем в…"
  },
  "elite.elitnyeArhetipy.kogitor.cogitorPactStage4": {
    label: "Кости и мышцы трансмутируют в конструкты из сияющих кристаллов и колдовского пламени, частично просвечивающие через трещины в коже,",
    source: "Cogitor Pact Stage 4 / Стадия Пакта 4 (Когитор)", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Cogitor Pact Stage 4 / Стадия Пакта 4 (Когитор)»): максимум Очков Вдохновения +1; Черты Daemonic (3), Daemonic Armament (½I.b/½W.b) и Regeneration (1; тест по большей из I и W), Машина (всего 4) выдаются Конструктором. Вручную: смена внешности, вынуто…"
  },
  "elite.elitnyeArhetipy.kogitor.cogitorPactStage5": {
    label: "Полностью трансформируется в конструкт из сияющих кристаллов и колдовского пламени и даже поглощает всё снаряжение,",
    source: "Cogitor Pact Stage 5 / Стадия Пакта 5 (Когитор)", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Cogitor Pact Stage 5 / Стадия Пакта 5 (Когитор)»): максимум Очков Вдохновения +1, восстановление — 3 очка; +9 Ран и Черты Deadly Natural Weapons (3, кулаки), Warp Weapon, Swarm (1d5) и Машина (всего 5) выдаются Конструктором; «Смерть в поле зрения» бе…"
  },
  // ── Элитные_архетипы\Когнитэ — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.kognite.corruptedCall": {
    label: "Позволяет программировать пленных Астропатов для подмены имперских сообщений. При Гипно-Программировании Астропата может потратить 3 Успеха,",
    source: "Corrupted Call / Искаженный Зов", reader: "module/combat/cognitae.mjs useHypnoProgramming (галочка Астропат, 3 Успеха)"
  },
  "elite.elitnyeArhetipy.kognite.perfectMask": {
    label: "Комбинацией технологии и колдовства создаёт сложную обвязку, проецирующую ложный образ носителя в реальность.",
    source: "Perfect Mask / Совершенная Маска", reader: "module/combat/cognitae.mjs usePerfectMask / calibratePerfectMask"
  },
  "elite.elitnyeArhetipy.kognite.proxyVeil": {
    label: "Глубоким гипнозом сооружает подставную личность в сознании союзника. Потратив Очко Бесчестия и 4 часа работы,",
    source: "Proxy Veil / Замещающая Вуаль", reader: "module/combat/cognitae.mjs useProxyVeil"
  },
  "elite.elitnyeArhetipy.kognite.teacher": {
    label: "Талант в обучении, натаскивающий компетентных агентов за считанные дни. Проводит сеанс обучения за 1 час вместо 1 смены, удваивая максимум своих Успехов в обучении, и может одновременно обучать до 10×I.b учеников вместо I.b. Не получает Усталости и штрафов за монотонную работу за последовательные сессии. NPC могут проходить до 2×I.b курсов обучения у него в месяц (на игровых персонажей и Миньонов бонус не распространяется). Реализовано всё, КРОМЕ «сеанс за 1 час вместо смены» — тот же класс допущения на слово стола, что у Медленной Смены Крафта: игровое время в Мастерской нигде не тикает.",
    source: "Teacher / Учитель",
    reader: "module/rules/training-advantage.mjs::hasTeacherTalent — module/rules/training.mjs (studentCapFromBonus/studentMonthlyCap/trainingXpGain doubleTeacher) — module/apps/craft-workshop.mjs::_rollTrainingSession (без Усталости учителю)/_finishTrainingCourse"
  },
  "elite.elitnyeArhetipy.kognite.thousandPapercuts": {
    label: "Способны поставить на службу имперскую бюрократию. Успешно внедрившись в местный Администратум (может занять целую миссию),",
    source: "Thousand Papercuts / Тысяча Бумажных Порезов", reader: "module/combat/cognitae.mjs useThousandPapercuts"
  },
  // ── Элитные_архетипы\Коготь_Варпа — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.kogotVarpa.rift": {
    label: "Впиваясь в разлом реальности, обрушивает его внутрь себя, вызывая взрыв Варп-энергий. Когда открывает разрыв в Варп,",
    source: "Rift / Разлом", reader: "module/combat/warp-talon-talents.mjs::useRift (кнопка Таланта), rules/warp-talon-talents.mjs::riftDice/riftSummons/riftHits"
  },
  "elite.elitnyeArhetipy.kogotVarpa.speedOfThought": {
    label: "Расстояние и время лишены смысла в Варпе. Находясь в Варпе, может потратить полное действие и пройти тест Navigation(Warp)+0,",
    source: "Speed of Thought / Со Скоростью Мысли", reader: "module/combat/warp-talon-talents.mjs::useSpeedOfThought (только в Варпе — rules/warp-talon-talents.mjs::inWarp)"
  },
  "elite.elitnyeArhetipy.kogotVarpa.vulture": {
    label: "Может восстанавливать мистические силы, поглощая частицы души жертвы после смерти. Получает ½Cor.b (окр.▲) дополнительных Очков Бесчестия,",
    source: "Vulture / Стервятник", reader: "пул resourcePool «vulture» на Таланте; трата — module/combat/warp-talon-talents.mjs::useVeilRender/useRift (payVeil)"
  },
  "elite.elitnyeArhetipy.kogotVarpa.warpFlash": {
    label: "Раны в реальности, открываемые Когтями Варпа, выпускают наружу противоестественный не-свет, пожирающий обычное освещение.",
    source: "Warp Flash / Варп Вспышка", reader: "module/combat/warp-talon-talents.mjs::warpFlash (из useVeilRender на входе и выходе); Ослепление до конца следующего Хода цели — module/rules/until-turn-end.mjs (снимает module/combat/condition-ticks.mjs::processConditionTurnEnd; Sahara 586-8aaf)"
  },
  "elite.elitnyeArhetipy.kogotVarpa.warpTrail": {
    label: "Может преследовать жертв по следу, что оставляют их души. Может пройти тест Awareness−30,",
    source: "Warp Trail / Варп-След", reader: "module/combat/warp-talon-talents.mjs::useWarpTrail, rules/warp-talon-talents.mjs::warpTrailMod"
  },
  // ── Элитные_архетипы\Колдун_Рубрики — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.koldunRubriki.infernalShells": {
    label: "Инферно-болты Тзинча поражают душу и являются ключевым инструментом для резьбы. При наличии минимальных инструментов может потратить 1 час,",
    source: "Infernal Shells / Инфернальные Снаряды", reader: "см. ability.infernalShells (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.koldunRubriki.nexusOfSouls": {
    label: "Связь с одним из големов укреплена ритуалами, объединяющими их разумы и души. Голем действует в Инициативу колдуна и является его Псайбером.",
    source: "Nexus Of Souls / Узы Душ", reader: "см. ability.nexusOfSouls (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.koldunRubriki.psychicEcho": {
    label: "Сотворив заклинание, направляет энергии сквозь душу голема. Раз в Ход после успешной манифестации психосилы может усилить регенерацию одного…",
    source: "Psychic Echo / Психическое Эхо", reader: "см. ability.psychicEcho (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.koldunRubriki.rebornInDust": {
    label: "За полное действие может потратить Очко Бесчестия и пройти психотест W−20 в Усиленном режиме,",
    source: "Reborn in Dust / Возрождён во Прахе", reader: "см. ability.rebornInDust (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.koldunRubriki.sekhmet": {
    label: "Освоил вселение душ големов в более продвинутые доспехи. Может создавать големов в Терминаторских Доспехах вместо обычных силовых.",
    source: "Sekhmet / Сехмет", reader: "см. ability.sekhmet (Sahara 1-54b9)"
  },
  // ── Элитные_архетипы\Король_Червей — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.korolChervey.freeRoamer": {
    label: "Может отпустить один из конструктов из-под прямого контроля, убрав его из лимита Cor.b.",
    source: "Free Roamer / Свободный Скиталец", reader: "module/combat/worm-king.mjs releaseSwarm; combat/worm-master.mjs activeSwarmsOf не считает отпущенных"
  },
  "elite.elitnyeArhetipy.korolChervey.kingSPlate": {
    label: "Один из Роёв обволакивает его и становится живым доспехом из хитина и мышц. За полудействие поглощает один Рой в базовом контакте: рой уничт…",
    source: "King's Plate / Латы Короля", reader: ""
  },
  "elite.elitnyeArhetipy.korolChervey.maggotMark": {
    label: "Может создать крохотного опарыша и одарить им слугу или союзника. Опарыш зарывается в плоть и отмечает носителя как союзника для конструктов…",
    source: "Maggot Mark / Метка Опарыша", reader: "module/combat/worm-king.mjs markWithMaggot (метка maggotMarkOf)"
  },
  "elite.elitnyeArhetipy.korolChervey.shellGuard": {
    label: "За три полных действия один из Роёв под прямым контролем поглощает от 200 кг плоти и окукливается (куколка беспомощна, теряет Трейт Swarm).",
    source: "Shell Guard / Стражи Панциря", reader: "module/combat/worm-king.mjs pupateShellGuard (шаблоны, срок куколки)"
  },
  "elite.elitnyeArhetipy.korolChervey.wormwalker": {
    label: "За полное действие один из Роёв растекается и набрасывается на трупы в радиусе 7м, забираясь внутрь и замещая мышцы и органы чувств.",
    source: "Wormwalker / Червеход", reader: "module/combat/worm-king.mjs useWormwalker (трупы в 7 м, −5 Ран Роя за труп)"
  },
  // ── Элитные_архетипы\Кузнец_Крови — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.kuznetsKrovi.bloodShield": {
    label: "Утоляя голод демонического оружия кровью врагов, создаёт кокон из кровавых нитей, поглощающий удары.",
    source: "Blood Shield / Кровавый Щит", reader: ""
  },
  "elite.elitnyeArhetipy.kuznetsKrovi.boundByBlood": {
    label: "Узы порабощённого демона с Кузнецом пробивают Завесу, позволяя протащить демона обратно в реальность через существующую трещину.",
    source: "Bound by Blood / Связанный Кровью", reader: "module/apps/ritual-cast.mjs (строка жертвы) → rules/blood-smith-talents.mjs::boundByBloodSacrifice"
  },
  "elite.elitnyeArhetipy.kuznetsKrovi.daemonPlate": {
    label: "Может вселить порабощённого демона в любой полный доспех. Такой демонический доспех даёт владельцу Трейты Daemonic,",
    source: "Daemon Plate / Демонические Латы", reader: "module/combat/blood-smith-talents.mjs::useDaemonPlate (Механика на доспехе), combat/actor-control-sync.mjs::plateChanged/plateClock и actor-control-cast.mjs (Владычество носителя при надевании и каждые сутки)"
  },
  "elite.elitnyeArhetipy.kuznetsKrovi.fealty": {
    label: "Поработив демона в схватке, может потребовать его Истинное Имя, и тот обязан его раскрыть.",
    source: "Fealty / Присяга", reader: "ПРАВИЛО СТОЛА (справка Аудита 04.12.2026): требование Истинного Имени у порабощённого демона решает стол — галочка в окне броска."
  },
  "elite.elitnyeArhetipy.kuznetsKrovi.unforge": {
    label: "Одного слова достаточно, чтобы разрушить своё демоническое оружие. Раз в Ход за свободное действие может уничтожить одно демоническое оружие…",
    source: "Unforge / Расковать", reader: "module/combat/blood-smith-talents.mjs::useUnforge, rules/blood-smith-talents.mjs::unforgeFormula"
  },
  // ── Элитные_архетипы\Лакрималлус — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.lakrimallus.assemblyLine": {
    label: "Программирует рабов на простое независимое производство. Орды Миньонов тех-траллов пассивно генерируют 1 Успех за каждые 3 Магнитуды в сутки…",
    source: "Assembly Line / Сборочная Линия", reader: "combat/lacrimallus.mjs::useAssemblyLine (Успехи Орд тех-траллов за сутки → пул resourcePool assemblyLine)"
  },
  "elite.elitnyeArhetipy.lakrimallus.chainsOfProduction": {
    label: "Модифицирует рабов минимальной кибернетикой для Ноосферной синхронизации. За 1 минуту может аугментировать человека,",
    source: "Chains of Production / Цепи Производства", reader: "rules/mechanicus-craft.mjs (переброс Крафта в apps/craft-workshop.mjs), combat/lacrimallus.mjs::useChainsOfProduction (смерть на 1–3)"
  },
  "elite.elitnyeArhetipy.lakrimallus.cyberShepherd": {
    label: "Командные алгоритмы позволяют дирижировать ордами траллов в бою. Может давать Команды Ордам тех-траллов,",
    source: "Cyber-Shepherd / Кибер-Пастырь", reader: "rules/command.mjs::commandReachFor ← rules/lacrimallus-talents.mjs::cyberShepherdReach (Орда тех-траллов получает Команды)"
  },
  "elite.elitnyeArhetipy.lakrimallus.inhumanResources": {
    label: "Продвинутые хирургические алгоритмы позволяют рациональнее расходовать плоть мёртвых.",
    source: "Inhuman Resources / Бесчеловечные Ресурсы", reader: "rules/lacrimallus-talents.mjs::corpsesPerThrall, combat/lacrimallus.mjs::useInhumanResources/useRapidEmbrace"
  },
  "elite.elitnyeArhetipy.lakrimallus.rapidEmbrace": {
    label: "Если имеет медицинский механодендрит и 2 механодендрита, может вместо 1 минуты потратить на подъём тех-тралла из трупов в пределах 3м от себ…",
    source: "Rapid Embrace / Быстрые Объятья", reader: "combat/lacrimallus.mjs::useRapidEmbrace (полудействие + 2 ⚙, трупы на тралла)"
  },
  "elite.elitnyeArhetipy.lakrimallus.thrallOverclock": {
    label: "Алгоритмы оптимизации понукают траллов к повышенной эффективности ценой износа. Тех-траллы и Орды могут перебрасывать тесты,",
    source: "Thrall Overclock / Разгон Траллов", reader: "combat/lacrimallus.mjs::useThrallOverclock (1d10 непогл. R тралла / Магнитуда Орды)"
  },
  // ── Элитные_архетипы\Ламия — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.lamiya.crueltyOfThePoison": {
    label: "Если жертва имеет свойство Отравление, все Toxic против неё получают +2 к рейтингу, а сама жертва — штраф −20 на сопротивление всем ядам.",
    source: "Cruelty of the Poison / Жестокость Яда", reader: ""
  },
  "elite.elitnyeArhetipy.lamiya.daughterOfShiamesh": {
    label: "Если жертва получает дозу Детокса против яда персонажа, бросьте 1d10: на 1-8 детокс не выводит яд.",
    source: "Daughter of Shiamesh / Дочь Шаимеш", reader: ""
  },
  "elite.elitnyeArhetipy.lamiya.handsInAPoison": {
    label: "Иммунен ко всем ядам R2 и ниже, а также ко всем ядам низших рас R3 и ниже. Автоматически распознаёт яд, пытающийся на него воздействовать.",
    source: "Hands In A Poison / Руки В Яде", reader: ""
  },
  "elite.elitnyeArhetipy.lamiya.lhamaeanKiss": {
    label: "Целуя другого персонажа в губы, может пройти тест Trade (Chymist)(I)+10 vs T+0 (против яда) и за каждый успех нанести 1d5 непоглощаемого C(T…",
    source: "Lhamaean Kiss / Ламеянский Поцелуй", reader: ""
  },
  "elite.elitnyeArhetipy.lamiya.saltOnTheWound": {
    label: "Пробив вражескую броню и нанеся непоглощённый урон, может пройти тест A+10 и достать флакон с ядом вектора Рана или Контакт,",
    source: "Salt On The Wound / Соль На Рану", reader: ""
  },
  "elite.elitnyeArhetipy.lamiya.shardOfPoison": {
    label: "Потратив 8 часов работы, может заменить кристалл осколочного оружия, окунув его в любой имеющийся яд. Нужно 150 доз яда с вектором Инъекция,",
    source: "Shard of Poison / Осколок Яда", reader: ""
  },
  // ── Элитные_архетипы\Лорд_Дискордант — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.lordDiskordant.discordantDuo": {
    label: "Опытный Лорд-Дискордант умеет делиться дарами своей судьбы со скакуном. Верхом на Адском Сталкере может тратить свои Очки Бесчестия на эффек…",
    source: "Discordant Duo / Дискордантный Дуэт", reader: "module/combat/lord-discordant.mjs::useDiscordantDuo (кнопка верхом, 1 Очко Бесчестия)"
  },
  "elite.elitnyeArhetipy.lordDiskordant.hellbound": {
    label: "Сделки с Кузницей Душ дают доступ к продвинутым ритуалам связывания демона с машиной. Может за смену работы отметить машину доп.",
    source: "Hellbound / Адосвязанный", reader: "module/combat/lord-discordant.mjs::useHellbound (список машин с рунами, предел ½W.b — rules/lord-discordant.mjs::hellboundMark)"
  },
  "elite.elitnyeArhetipy.lordDiskordant.stalkersmith": {
    label: "Даже лишённый скакуна легко его заменит за счёт рутин создания оболочки и ритуала вселения. Делает тесты Крафта оболочки Адского Сталкера,",
    source: "Stalkersmith / Кузнец Сталкеров", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Stalkersmith / Кузнец Сталкеров»): галочка +30 в окне Ремесла и Технологии — ставит игрок, когда тест касается оболочки Адского Сталкера (крафт, ремонт). Вручную: +30 к Ритуалу Машинной Одержимости для оболочки и Банк Успехов 50 для её…"
  },
  "elite.elitnyeArhetipy.lordDiskordant.torturedSpirit": {
    label: "Вырывает духи машин вместе с когитаторами из избранных повреждённых им машин и встраивает их в оболочку Адского Сталкера.",
    source: "Tortured Spirit / Истерзанный Дух", reader: "module/combat/lord-discordant.mjs::useTorturedSpirit (раз в Раунд: эффект Вора Духов на 1 дух)"
  },
  // ── Элитные_архетипы\Малагра — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.malagra.fellDischarge": {
    label: "Может обратить сердце мотивирующей силы Механикум против него самого. Успешно используя Numerica Dominion,",
    source: "Fell Discharge / Жестокая Разрядка", reader: "combat/malagra.mjs::useFellDischarge (Катушка цели → 0, Раны мимо брони и T, Усталость, Оглушение 1 Раунд)"
  },
  "elite.elitnyeArhetipy.malagra.iovex": {
    label: "Мощь мотивирующей силы покоряется его воле. Когда Совершенная Катушка активирована, может увеличивать урон всех Люминен Техночудес на 1d10 и…",
    source: "Iovex / Йовекс", reader: "sheets/tabs/tech.mjs::activateTechMiracle ← rules/malagra-talents.mjs::malagraMiracleMods (+1d10 урона, +½P.b Pen, Компенсатор проваливается)"
  },
  "elite.elitnyeArhetipy.malagra.magnetomorphosis": {
    label: "Мастерство в манипуляции магнитными полями не знает равных. Активируя Ferric Commandment, вместо двух магнитных рук получает I.",
    source: "Magnetomorphosis / Магнитоморфоз", reader: "combat/malagra.mjs::useMagnetomorphosis (бюджет I.b — rules/malagra-talents.mjs::magnetoPlan; AE кокона +AP / Страх 2)"
  },
  "elite.elitnyeArhetipy.malagra.prescontax": {
    label: "Мысли и тайны Механикум открыты перед Малагрой. Используя Numerica Delving, чтобы прочесть память жертвы,",
    source: "Prescontax / Пресконтакс", reader: "combat/malagra.mjs::usePrescontax (+1d5 воспоминаний, авто-провал жертвы)"
  },
  "elite.elitnyeArhetipy.malagra.rogoex": {
    label: "Раскрывает функции поведенческих анализаторов в кортексе, позволяющие предсказывать мыслительные процессы других посвящённых.",
    source: "Rogoex / Рогоекс", reader: "combat/malagra.mjs::useRogoex (For.Lore (Mechanicum)(I) вместо Scrutiny/Intimidate/Interrogate — combat/mech1-rolls.mjs)"
  },
  "elite.elitnyeArhetipy.malagra.venefactor": {
    label: "Рутины таинств Бога Машины выжжены в схемах и памяти, став столь же естественными, как работа респираторного блока.",
    source: "Venefactor / Вэнефактор", reader: "combat/malagra.mjs::processMalagraTurnStart (+1 ОД и +1 Реакция в начале Хода; ограничение трат — за игроком)"
  },
  // ── Элитные_архетипы\Мастер_Казней — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.masterKazney.finalExecution": {
    label: "Обрушивает удары нарастающей мощи. Совершая атаку Казнью, может потратить Очко Трофеев,",
    source: "Final Execution / Окончательная Казнь", reader: "РЕАЛИЗОВАНО (27.10.2026, Sahara task-bbe1; Fear(2) — 30.10.2026, Sahara fear-2): кнопка «Окончательная Казнь» в окне рукопашной атаки — свойства Extreme(9)/Proven(5) первой атаки серии (Раунд), следующие атаки серии: Extreme на 1 ниже, Proven на 1 выше; Очко Трофеев (пул system.trophyPoints (module/rules/trophy-points.mjs, максимум P.b, ячейка «Трофеи» в шапке листа)) списывается при подтверждении атаки, один раз на серию, отказ без Очка — module/combat/final-execution.mjs::commitFinalExecution (окно — module/sheets/attack/dialog.mjs, строка — module/sheets/attack/markup.mjs). Fear(2) за убийство: бросок несёт opts.finalExecution → карточка атаки (data-final-execution) → module/combat/damage.mjs метит жертву (module/combat/final-execution.mjs::markLastFinalExecutionHit) → констатация смерти в том же Раунде (module/sheets/tabs/body.mjs::setDeceased → module/combat/final-execution.mjs::offerFinalExecutionFearAfterKill) выдаёт убийце копию Трейта Fear из пака на 1 Раунд (module/rules/temp-grant.mjs, expiresAtRound = Раунд + 1); не владеющему убийцей не-ГМу — карточка с кнопкой (hooks.mjs, .wh-fe-fear-btn). Допатаки Казни — отдельная Черта «Казнь» (module/combat/execution.mjs). «Убивает» = смерть констатирована; «1 Раунд» = ровно Раунд от убийства, до того же Хода следующего Раунда (module/rules/temp-grant.mjs::expiresAtTurn, Sahara 2-3d54). Окно продолжения Казни в оплаченной серии взводит Талант само (module/combat/final-execution.mjs::finalExecutionAutoArm, Sahara 2-3d54)"
  },
  "elite.elitnyeArhetipy.masterKazney.markedPrey": {
    label: "За свободное действие может потратить очко Трофеев, чтобы отметить достойную трофея цель в прямой видимости или Трейта Unnatural Senses,",
    source: "Marked Prey / Отмеченная Добыча", reader: "РЕАЛИЗОВАНО (30.10.2026, Sahara fear-2): кнопка 🎯 в ячейке «Трофеи» шапки листа (module/sheets/actor-sheet.mjs::onTrophyMarkPrey → module/combat/marked-prey.mjs::markPreyFromTarget) отмечает выцеленную цель: «достойна ли цель» решает ГМ диалогом, 1 Очко Трофеев списывается автоматически (module/rules/trophy-points.mjs), отметка — флаг markedPrey, действует пока у цели не констатирована смерть или не отмечена другая; Преимущество (два броска d100, лучший) на атаки Казни — двуручное оружие в двуручном хвате, носитель Черты «Казнь» — по отмеченной цели: module/combat/marked-prey.mjs::markedPreyAdvantage → module/sheets/attack/dialog.mjs (opts.reroll), памятка в окне атаки — module/sheets/attack-dialog.mjs. НЕ автоматизировано: дальность Unnatural Senses «до P км» (у зрения токена нет числа дальности) и проверка «прямая видимость / Unnatural Senses» — подтверждает стол"
  },
  "elite.elitnyeArhetipy.masterKazney.mistLeap": {
    label: "За полное действие может потратить очко Трофеев и телепортироваться Трейтом Mistwalker в базовый контакт с достойной трофея добычей в предел…",
    source: "Mist Leap / Туманный Прыжок", reader: "см. ability.mistLeap (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.masterKazney.mistSavior": {
    label: "Служащие телохранителями Мастера Казней подменяют собой союзников. Приняв на себя удар Трейтом Fanatic, может поменяться с целью местами,",
    source: "Mist Savior / Спаситель Туманов", reader: "см. ability.mistSavior (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.masterKazney.trophiesOfJudgement": {
    label: "Включает доп. ритуалы в обряды трофеев, черпая силу из казней преступивших законы банды. Честно (по мнению ГМа) определив вину члена банды,",
    source: "Trophies of Judgement / Трофеи Приговора", reader: "РЕАЛИЗОВАНО (30.10.2026, Sahara fear-2): возврат 1 Очка Трофеев (не выше P.b) по решению ГМа — кнопка «Приговор исполнен» на карточке убийства (module/combat/trophy-kill.mjs::offerTrophyAfterKill → module/hooks.mjs, .wh-trophy-judgement-btn) и кнопка ⚖ в ячейке «Трофеи» шапки листа для перерывов между миссиями (module/sheets/actor-sheet.mjs::onTrophyJudgement → module/combat/trophy-kill.mjs::restoreJudgementTrophy); только ГМ, диалог называет условия книги (вина определена честно, не раб и не слуга, приговор исполнен); раз на карточку"
  },
  "elite.elitnyeArhetipy.masterKazney.trophiesOfTriumph": {
    label: "Сила Богов позволяет извлекать больше силы из достойных трофеев. Убив достойную трофея цель с Inf 30-59, получает 2 очка Трофеев;",
    source: "Trophies of Triumph / Трофеи Триумфа", reader: "РЕАЛИЗОВАНО ЧАСТИЧНО (27.10.2026, Sahara task-bbe1): сумма за убитую цель по Inf (30–59 — 2, 60–79 — 3, 80+ — 4) считается module/rules/trophy-points.mjs::trophyAwardAmount; кнопка «Трофей» на карточке убийства, решение ГМа (достойна ли цель) — module/combat/trophy-kill.mjs::awardTrophy, пул system.trophyPoints (module/rules/trophy-points.mjs, максимум P.b, ячейка «Трофеи» в шапке листа)"
  },
  // ── Элитные_архетипы\Медуза — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.meduza.alienConsciousnessAlienPowers": {
    label: "Медуза игнорирует все психосилы Телепатии, применяя свои эффекты на противников как обычно и игнорируя урон от телепатических сил.",
    source: "Alien Consciousness, Alien Powers / Чуждое Сознание, Чуждые Силы", reader: "module/hooks.mjs (гейт Теста Сопротивления: Телепатия не действует на медузу, «Извне» цели не гасит её силы) + combat/medusa.mjs::useEmotionalExplosion; rules/medusa-talents.mjs::hasAlienConsciousness"
  },
  "elite.elitnyeArhetipy.meduza.emotionalExplosion": {
    label: "Получает дополнительную атаку для трейта Эмпат — Emotional Explosion (Exotic Пистолет, дальность 70 м, S/–/–, Незримая).",
    source: "Emotional Explosion / Эмоциональный Взрыв", reader: "module/combat/medusa.mjs::useEmotionalExplosion / processMedusaTurnStart; оружие выдаёт запись Конструктора kind:equipment"
  },
  "elite.elitnyeArhetipy.meduza.emotionalVision": {
    label: "Получает Unnatural Senses (W), реагирующее на всех живых существ, способных ощущать эмоции — даже слабые и холодные вроде прагматизма.",
    source: "Emotional Vision / Эмоциональное Зрение", reader: "запись Конструктора kind:trait (Unnatural Senses, рейтинг wpv) + module/combat/medusa.mjs::useEmotionalVision (W−30)"
  },
  "elite.elitnyeArhetipy.meduza.extremeSensations": {
    label: "Когда во время битвы вражеский псайкер впервые получает критический эффект, медуза может пройти тест W+10 и при успехе немедленно объявить с…",
    source: "Extreme Sensations / Экстремальные Ощущения", reader: "module/combat/medusa.mjs::useExtremeSensations / processMedusaTurnStart"
  },
  "elite.elitnyeArhetipy.meduza.materialWreck": {
    label: "Получает изменённую версию Волны Эмпатии, теряющую Warp Weapon и наносящую урон вражеской технике.",
    source: "Material Wreck / Материальное Крушение", reader: "запись Конструктора kind:equipment (оружие Material Wreck) + rules/medusa-talents.mjs::empathAttackPreset (+бPR, тест W)"
  },
  // ── Элитные_архетипы\Мейстер — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.meyster.maesterPactStage1": {
    label: "Получает видение диковинного аппарата, который может за смену работы собрать из медицинских инструментов и подручных материалов.",
    source: "Maester Pact Stage 1 / Стадия Пакта 1 (Мейстер)", reader: "module/combat/maester.mjs useProjector; lifeVirusTurnStart (спад Сверхукрепления); пулы doses/cultivation (resourcePool)"
  },
  "elite.elitnyeArhetipy.meyster.maesterPactStage2": {
    label: "Может вкалывать инъекции Вируса Жизни в любое существо, а не только в пациента, под которого они приготовлены,",
    source: "Maester Pact Stage 2 / Стадия Пакта 2 (Мейстер)", reader: "module/combat/maester.mjs maesterRevive; useProjector полудействие; injectLifeVirus чужая доза; пулы doses/cultivation (resourcePool)"
  },
  "elite.elitnyeArhetipy.meyster.maesterPactStage3": {
    label: "Вместо восстановления 3 Аблативных Ран Прожектором (бесплатным или за полудействие) может выбрать: цель немедленно пытается вылечиться Трейт…",
    source: "Maester Pact Stage 3 / Стадия Пакта 3 (Мейстер)", reader: "module/combat/maester.mjs useProjector меню Стадии 3; maesterRevive за 1 Культивацию; пулы doses/cultivation (resourcePool)"
  },
  "elite.elitnyeArhetipy.meyster.maesterPactStage4": {
    label: "Отныне считается демоном в Хосте собственного тела и получает Трейт Daemonic (3). При смерти или изгнании может быть призван как низший демо…",
    source: "Maester Pact Stage 4 / Стадия Пакта 4 (Мейстер)", reader: "module/combat/maester.mjs запись trait Daemonic (3); useProjector меню Культивации; пулы doses/cultivation (resourcePool)"
  },
  "elite.elitnyeArhetipy.meyster.maesterPactStage5": {
    label: "Когда тратит полудействие на дополнительное использование Прожектора в Ход, может применять эти срабатывания на другие цели,",
    source: "Maester Pact Stage 5 / Стадия Пакта 5 (Мейстер)", reader: "module/combat/maester.mjs maesterAura; useProjector полудействие Стадии 5; пулы doses/cultivation (resourcePool)"
  },
  // ── Элитные_архетипы\Монарх — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.monarh.awakening": {
    label: "Электростимуляцией и ослаблением рунических цепей пробуждает вассала к полному бодрствованию.",
    source: "Awakening / Пробуждение", reader: "combat/monarch.mjs::useAwakening (+3 к ОД вассала, встречный W+0 — rules/test-kind.mjs::resolveOpposed; проигрыш — «Под контролем» до следующего Хода)"
  },
  "elite.elitnyeArhetipy.monarh.cerebralChanneling": {
    label: "Тонкая калибровка контрольных цепей Короны позволяет эффективнее координировать долговременные усилия вассалов.",
    source: "Cerebral Channeling / Церебральный Поток", reader: "combat/monarch.mjs::useVassalAp ← rules/monarch-talents.mjs::vassalApCost (поддержание вдвое, окр.▼)"
  },
  "elite.elitnyeArhetipy.monarh.dragonMonarch": {
    label: "Может одновременно контролировать несколько подключённых мозгов. Позволяет одновременно активировать ещё одного порабощённого псайкера (кажд…",
    source: "Dragon Monarch / Монарх Дракон", reader: "packs-src Dragon Monarch: resourcePool vassalApDragon; combat/monarch.mjs::processMonarchTurnStart (+1 ОД)"
  },
  "elite.elitnyeArhetipy.monarh.neuronist": {
    label: "Научился обучать одного из вассалов. Может тратить свой опыт, чтобы изучать новые психосилы для одного из своих псайкеров.",
    source: "Neuronist / Нейронист", reader: "combat/monarch.mjs::useNeuronist (опыт → experience.spentOther)"
  },
  // ── Элитные_архетипы\Моритат — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.moritat.beltFeed": {
    label: "Модифицирует ранец для хранения болтов или пуль и создаёт продвинутую ленту, подающую патроны.",
    source: "Belt Feed / Ленточное Питание", reader: "module/combat/moritat-talents.mjs::useBeltFeed (метка beltFed, пул beltFeed), rules/moritat-talents.mjs::beltFeedTransfer"
  },
  "elite.elitnyeArhetipy.moritat.flyBy": {
    label: "Способен танцевать в воздухе вокруг врагов, появляясь в их поле зрения на долю секунды для меткого выстрела и скрываясь от ответного огня.",
    source: "Fly-By / Пролётом", reader: "module/combat/moritat-talents.mjs::useFlyBy → combat/free-shot.mjs (вид flyBy), rules/moritat-talents.mjs::flyByBlockReason"
  },
  "elite.elitnyeArhetipy.moritat.lightningFingers": {
    label: "Может применять Таланты Quick Draw и Quick Store к пистолетам с питанием от кабеля или ленты и не получает штрафов на вытягивание и складыва…",
    source: "Lightning Fingers / Молниеносные Пальцы", reader: "module/constants/rig.mjs::inAwkwardRigLocation → rules/moritat-talents.mjs::lightningFingersIgnoresRig"
  },
  "elite.elitnyeArhetipy.moritat.loneWarrior": {
    label: "Полагается только на себя. Когда в пределах 15м нет ни одного дружественного персонажа, не получает преимуществ дружественных психосил и не находится в секторе обстрела дружественного Караула,",
    source: "Lone Warrior / Одинокий Воин", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Lone Warrior / Одинокий Воин»): строка переброса «Одинокий Воин» в окне атаки (лучший из двух). Условия (стрелковая атака, ни одного союзника в 15 м, нет дружественных психосил и Караула) и «раз в Раунд» отмечает игрок."
  },
  "elite.elitnyeArhetipy.moritat.mortido": {
    label: "Танцует на грани верной гибели. В начале своего Хода, если в его поле зрения есть противники, может потратить все свои Реакции,",
    source: "Mortido / Мортидо", reader: "module/combat/elite-buttons.mjs::useMortido (кнопка Таланта)"
  },
  "elite.elitnyeArhetipy.moritat.outgun": {
    label: "Винтовки движутся в руках с лёгкостью и грацией пистолетов. Может считать любую винтовку, которую держит в одной руке,",
    source: "Outgun / Огневая Мощь", reader: "Возможность weapon.oneHandedRifle (rules/hands.mjs); rules/moritat-talents.mjs::outgunRifle (Молниеносные Пальцы)"
  },
  // ── Элитные_архетипы\Ночной_Демон — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.nochnoyDemon.darknessIsOurHome": {
    label: "Находясь во Тьме, получает Unnatural S и T (+4) от неестественных нитей тьмы. До F.b Мандрагор по воле персонажа могут получить этот бонус.",
    source: "Darkness is Our Home / Тьма Дом Родной", reader: ""
  },
  "elite.elitnyeArhetipy.nochnoyDemon.freezeTheBlood": {
    label: "Получив попадание от рукопашной атаки персонажа, цель проходит тест T−20 (против холода) или получает на Провалы раундов следующие эффекты:…",
    source: "Freeze the Blood / Заморозить Кровь", reader: ""
  },
  "elite.elitnyeArhetipy.nochnoyDemon.shimmeringBodies": {
    label: "Получает бонусы на уворот (бонус и преимущество) даже при Тусклом или Искусственном Свете, а Слабый Свет считает за Тьму.",
    source: "Shimmering Bodies / Мерцающие Тела", reader: ""
  },
  "elite.elitnyeArhetipy.nochnoyDemon.skullsToTheThroneOfMandrakes": {
    label: "Убив существо с Inf 40 и выше, за полудействие может отрезать и освежевать его голову. Собирая черепа в одном месте,",
    source: "Skulls to the Throne of Mandrakes / Черепа Трону Мандрагор", reader: ""
  },
  "elite.elitnyeArhetipy.nochnoyDemon.theColdOfDarkness": {
    label: "В радиусе 24 метров существует аура абсолютного холода, сравнимого с сильной зимой арктического мира. Мандрагоры к нему иммунны; остальные,",
    source: "The Cold of Darkness / Холод Тьмы", reader: ""
  },
  "elite.elitnyeArhetipy.nochnoyDemon.theGlimmerOfBlades": {
    label: "В качестве Детальной Команды (5 Успехов) может добавить свойство Warp Weapon себе и подчинённым на рукопашные атаки оружием из Мерцающей Ста…",
    source: "The Glimmer of Blades / Мерцание Клинков", reader: ""
  },
  // ── Элитные_архетипы\Облитератор — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.obliterator.broadside": {
    label: "Уменьшает штраф на стрельбу тяжёлым оружием и винтовками с двух рук (в любой комбинации) на 10 (считается сам). Вручную: преимущество Прицеливания обеим атакам по одной цели.",
    source: "Broadside / Залп", reader: "module/rules/dual-wield.mjs — dualWieldMods (−10 к парному штрафу на паре тяжёлого/винтовок)"
  },
  "elite.elitnyeArhetipy.obliterator.bulletEater": {
    label: "Может поглощать специализированные боеприпасы и хранить их внутри тела. Может заряжать их в подходящее оружие и менять боеприпасы в оружии,",
    source: "Bullet Eater / Пожиратель Пуль", reader: "module/combat/obliterator-talents.mjs::useBulletEater"
  },
  "elite.elitnyeArhetipy.obliterator.fireproof": {
    label: "Бронированное тело отращивает огнеупорный слой и систему пожаротушения. Получает иммунитет к эффекту Горения и +5 AP против E(Fl) Dmg.",
    source: "Fireproof / Огнеупорный", reader: "module/combat/extinguisher.mjs::useFireproof (кнопка)"
  },
  "elite.elitnyeArhetipy.obliterator.mutilator": {
    label: "Модифицирует себя для ближнего боя. Может за полудействие потерять Трейт Auto-Stabilized и убрать ограничение на Бег и скорость Натиска,",
    source: "Mutilator / Расчленитель", reader: "module/combat/obliterator-talents.mjs::useMutilator; перебросы — rules/obliterator-talents.mjs::mutilatorRules (источник astartesElite)"
  },
  "elite.elitnyeArhetipy.obliterator.selfForging": {
    label: "Может поглощать броню так же, как оружие и инструменты. Поглощение занимает 5 минут вместо полного действия и позволяет отращивать модификац…",
    source: "Self-Forging / Самоперековывание", reader: "module/combat/obliterator-talents.mjs::useSelfForging (частично: системы брони — вручную)"
  },
  "elite.elitnyeArhetipy.obliterator.shredder": {
    label: "Сконцентрировавшись, способен ощетиниться десятками или сотнями небольших стволов, палящих во все стороны.",
    source: "Shredder / Измельчитель", reader: "module/combat/obliterator-talents.mjs::useShredder, rules/obliterator-talents.mjs::shredderHordeHits"
  },
  "elite.elitnyeArhetipy.obliterator.toTheTeeth": {
    label: "За полудействие может потратить Очко Бесчестия, чтобы отрастить любую винтовку или пистолет как наплечное оружие до конца боя/сцены.",
    source: "To the Teeth / До Зубов", reader: "module/combat/obliterator-talents.mjs::useToTheTeeth; rules/hands.mjs (isShoulderWeapon — рук не занимает)"
  },
  // ── Элитные_архетипы\Питати — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.pitati.livingBullet": {
    label: "Пропитывает узоры на рунных пулях собственной кровью, делая их продолжением плоти. Может вплетать психосилы Биомантии,",
    source: "Living Bullet / Живая Пуля", reader: "module/rules/runic-shot.mjs::runicWeaveAllowed → combat/pitati.mjs::weaveRunicPower"
  },
  "elite.elitnyeArhetipy.pitati.piercingShot": {
    label: "Переполняет пулю чистой психической мощью, превращая её в пушечное ядро. При Рунном Выстреле может вместо вплетения психосилы за полудействи…",
    source: "Piercing Shot / Сквозной Выстрел", reader: "module/combat/pitati.mjs::usePiercingShot → rules/runic-shot.mjs::runicShotBonus (тPR ×2); пролёт к следующей цели — pitati.mjs::piercingPassThrough (кнопка карточки) → rules/runic-shot.mjs::piercingNextHit"
  },
  "elite.elitnyeArhetipy.pitati.runicArtillery": {
    label: "Способен стрелять с невероятной дальностью. Совершая рунный выстрел после Полного Прицеливания при поддержании психосилы Preternatural Aware…",
    source: "Runic Artillery / Рунная Артиллерия", reader: "module/rules/range-penalty-immunity.mjs::runicArtilleryMarks → sheets/attack/mods.mjs, sheets/attack/form.mjs (только одиночный рунный выстрел); rules/runic-shot.mjs::runicFlightLine → combat/attack.mjs"
  },
  "elite.elitnyeArhetipy.pitati.seekerBullet": {
    label: "Пуля способна огибать препятствия и разворачиваться к цели. Вплетая в Рунный Выстрел Mind Over Matter (W+0),",
    source: "Seeker Bullet / Пуля Искатель", reader: "module/combat/pitati.mjs::weaveRunicPower/armSeekerBullet/seekerReturnHit → rules/runic-shot.mjs::seekerReady/seekerThresholdOffset → sheets/attack-dialog.mjs, combat/attack.mjs"
  },
  "elite.elitnyeArhetipy.pitati.timedExplosion": {
    label: "Умело заряжает пули психическими взрывами, чтобы они взорвались на расстоянии цели. Вплетая любой психический взрыв в Рунный Выстрел,",
    source: "Timed Explosion / Выдержанный Взрыв", reader: "module/combat/pitati.mjs::useTimedExplosion/injectPitatiButtons/takeTimedExplosionPoint → hooks.mjs (кнопка шаблона силы)"
  },
  // ── Элитные_архетипы\Ревенант — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.revenant.revenantPactStage1": {
    label: "Может за свободное действие вселить Мстительный Дух в одно из своих Оружий Возмездия, сделав его Демоническим Оружием,",
    source: "Revenant Pact Stage 1 / Стадия Пакта 1 (Ревенант)", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Revenant Pact Stage 1 / Стадия Пакта 1 (Ревенант)»): максимум Очков Мести +1; кнопка вселяет Духа в оружие — Демоническое Оружие с выбранными свойствами из таблиц Кхорна и Неделимого (число по Стадии); переселение или смена свойств — Очко Мести; «Дух ух…"
  },
  "elite.elitnyeArhetipy.revenant.revenantPactStage2": {
    label: "За свободное действие может потратить 1 Очко Мести, чтобы принять Грозную Форму до конца боя или сцены, окружив себя иллюзорной пеленой,",
    source: "Revenant Pact Stage 2 / Стадия Пакта 2 (Ревенант)", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Revenant Pact Stage 2 / Стадия Пакта 2 (Ревенант)»): максимум Очков Мести +1; кнопка «Грозная Форма» списывает Очко и до конца боя или сцены даёт Преимущество на Interrogate и Intimidate, переброс проваленных атак по Ненавистным целям и Преимущество по …"
  },
  "elite.elitnyeArhetipy.revenant.revenantPactStage3": {
    label: "Грозная Форма принимает ещё более пугающие и демонические формы, наслаиваясь поверх лица ужасающей маской, что даёт рейтинг Страха 1.",
    source: "Revenant Pact Stage 3 / Стадия Пакта 3 (Ревенант)", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Revenant Pact Stage 3 / Стадия Пакта 3 (Ревенант)»): максимум Очков Мести +1; Страх 1 в Грозной Форме (запись Стадии 2); −10 (Избирательные ещё −10) по Ревенанту в форме, ×2 при Заклятом Враге в бою для всех, кроме него; в начале своего Хода при Заклято…"
  },
  "elite.elitnyeArhetipy.revenant.revenantPactStage4": {
    label: "Отныне считается демоном в Хосте собственного тела и получает Трейт Daemonic (3). При смерти или изгнании может быть призван как низший демо…",
    source: "Revenant Pact Stage 4 / Стадия Пакта 4 (Ревенант)", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Revenant Pact Stage 4 / Стадия Пакта 4 (Ревенант)»): максимум Очков Мести +1; Черта Daemonic (3); в Грозной Форме, если Дух не в оружии, — 10 Аблативных Ран и кнопка «Воплощённый Дух» (телепорт 8 м, атака вне лимита, неощутимость на Раунд; лимит атак и …"
  },
  "elite.elitnyeArhetipy.revenant.revenantPactStage5": {
    label: "Может выбрать до 2 новых Оружий Возмездия: одно до R2 и одно до R3. Его Оружие Возмездия, сделанное Оружием Наследия,",
    source: "Revenant Pact Stage 5 / Стадия Пакта 5 (Ревенант)", reader: "РЕАЛИЗОВАНО (сверка Аудита 04.12.2026, заметка «Revenant Pact Stage 5 / Стадия Пакта 5 (Ревенант)»): максимум Очков Мести +1; кнопки — тест W+0 за убитую Ненавистную цель, «Убил Заклятого Врага» (Месть до максимума), «Пожрать душу» (W+0 против W+0, победа снимает цели Чудесное Спасение и Божественную…"
  },
  // ── Элитные_архетипы\Секутор — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.sekutor.destructor": {
    label: "Структурные анализаторы способны заметить мельчайшую слабину в броне. Может потратить Очко Бесчестия,",
    source: "Destructor / Деструктор", reader: "module/combat/secutor.mjs::useDestructor (кнопка, 1 Очко Бесчестия) → rules/secutor-talents.mjs::destructorPenBonus → combat/attack.mjs Pen"
  },
  "elite.elitnyeArhetipy.sekutor.fusillade": {
    label: "Уменьшает штраф за стрельбу из любой пары стрелкового оружия на 10, в т.ч. двух тяжёлых (считается сам). Вручную: тяжёлое оружие в баллистическом механодендрите без штрафов.",
    source: "Fusillade / Фузилада", reader: "module/rules/dual-wield.mjs — dualWieldMods (−10 к парному штрафу на паре стрелкового, как Тирантикос)"
  },
  "elite.elitnyeArhetipy.sekutor.gunzerker": {
    label: "Холодная ненависть Секутора более контролируема, чем у биологических существ. В начале Хода может пройти тест W+0,",
    source: "Gunzerker / Берсерк-Стрелок", reader: "module/combat/secutor.mjs::useGunzerker (тест W+0) → rules/secutor-talents.mjs::secutorRules (Ненависть +10 в стрельбе, источник eliteMech2)"
  },
  "elite.elitnyeArhetipy.sekutor.myrmidon": {
    label: "Интегрировал боевые алгоритмы суб-ордена Мирмидонов. Может считать винтовки пистолетами,",
    source: "Myrmidon / Мирмидон", reader: "module/rules/secutor-talents.mjs::meleeShotClass → sheets/attack/mods.mjs (стрельба в рукопашной) и combat/attack.mjs (бонус Уклонения цели)"
  },
  "elite.elitnyeArhetipy.sekutor.ordinator": {
    label: "Мощные внутренние гироскопы всегда удерживают его на ногах. Не может быть сбит с ног,",
    source: "Ordinator / Ординатор", reader: "module/rules/secutor-talents.mjs::ordinatorStands → rules/condition-guards.mjs, combat/status-resist.mjs; ordinatorGunRefusal → sheets/attack-dialog.mjs; ordinatorVehicleGun → sheets/attack/mods.mjs; ordinatorLoader → combat/reload.mjs"
  },
  "elite.elitnyeArhetipy.sekutor.sustainedAssault": {
    label: "С каждой атакой вносит правки в боевые алгоритмы, подстраиваясь под цель. Если атакует одну и ту же цель несколько раз подряд без переключен…",
    source: "Sustained Assault / Непрерывный Натиск", reader: "module/rules/secutor-talents.mjs::sustainedAssaultBonus (источник eliteMech2, +3 за атаку подряд); счёт — combat/secutor.mjs::noteSustainedAssault из combat/attack.mjs"
  },
  // ── Элитные_архетипы\Сибарит — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.sibarit.dracon": {
    label: "Может использовать Charm в отношении подчинённых вместо Command, получая при этом бонус F.b×3 на тесты командования.",
    source: "Dracon / Драконт", reader: ""
  },
  "elite.elitnyeArhetipy.sibarit.hekatrix": {
    label: "Может использовать A как характеристику для Intimidate. За Полное действие может пройти тест Trade (Dancer)(A)+20 и при успехе получить бону…",
    source: "Hekatrix / Гекатрица", reader: ""
  },
  "elite.elitnyeArhetipy.sibarit.helliarch": {
    label: "Может трижды за раунд перебрасывать любые тесты Operate (Aeronautica) и добавляет к манёвренности своего геллиона.",
    source: "Helliarch / Геллиарх", reader: ""
  },
  "elite.elitnyeArhetipy.sibarit.solarite": {
    label: "Пока персонаж в воздухе на крыльях от архетипа Бичеватель, получает Nimble (+10) и может перебрасывать проваленные тесты на избегание атаки.",
    source: "Solarite / Соларит", reader: ""
  },
  "elite.elitnyeArhetipy.sibarit.sybarite": {
    label: "Может иметь в отряде до 20 друкхари, если те из того же кабала, распространяя на них все бонусы как обычно.",
    source: "Sybarite / Сибарит", reader: ""
  },
  // ── Элитные_архетипы\Скорбные_Пасти — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.skorbnyePasti.darkOmens": {
    label: "Цель с Меткой Мести ощущает потусторонний страх, и сама судьба становится к ней менее благосклонна. Все проклятия, накладываемые на цель,",
    source: "Dark Omens / Тёмные Предзнаменования", reader: ""
  },
  "elite.elitnyeArhetipy.skorbnyePasti.fearIncarnate": {
    label: "Можно взять до 3 раз. За каждое взятие рейтинг Fear против цели с Меткой Мести растёт на +1.",
    source: "Fear Incarnate / Воплощение Страха", reader: ""
  },
  "elite.elitnyeArhetipy.skorbnyePasti.gameHasOnlyJustBegun": {
    label: "Может выпускать захваченную жертву из карманного измерения в любой участок тьмы, где находится сам,",
    source: "Game Has Only Just Begun / Игра Только Началась", reader: ""
  },
  "elite.elitnyeArhetipy.skorbnyePasti.iceKingdom": {
    label: "Приходя за целью с Меткой Мести, покрывает инеем и холодом всю поверхность в радиусе 500 метров от места появления,",
    source: "Ice Kingdom / Ледяное Царство", reader: ""
  },
  "elite.elitnyeArhetipy.skorbnyePasti.sentence": {
    label: "Время, за которое существо получает урон в W при нахождении в карманном измерении Скорбной Пасти, снижается до 1 дня.",
    source: "Sentence / Приговор", reader: ""
  },
  "elite.elitnyeArhetipy.skorbnyePasti.whisperOfDeath": {
    label: "Приходя за целью с Меткой Мести, заставляет её слышать в голове особенно сильный шёпот. Этот шёпот накладывает штраф −3×Inf.",
    source: "Whisper of Death / Шёпот Смерти", reader: ""
  },
  // ── Элитные_архетипы\Скульптор_Плоти — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.skulptorPloti.appolyon": {
    label: "Может изменять одного подопытного месяцами до полной неузнаваемости. Может потратить Очко Бесчестия,",
    source: "Appolyon / Аполион", reader: "module/combat/flesh-sculptor.mjs useFleshmolding (галочка Аполион)"
  },
  "elite.elitnyeArhetipy.skulptorPloti.eidolon": {
    label: "Позволяет превратить живого человека в податливую сжатую плоть, обвивающую его словно змея. Потратив три полных действия и тест Medicae+0,",
    source: "Eidolon / Эйдолон", reader: "module/combat/flesh-sculptor.mjs eidolonAbsorb / eidolonHeal; пул flesh (resourcePool)"
  },
  "elite.elitnyeArhetipy.skulptorPloti.narcissus": {
    label: "Мастерство позволяет проводить операции на себе. Может проводить ритуал Лепки Плоти на себе,",
    source: "Narcissus / Нарцисс", reader: "module/combat/flesh-sculptor.mjs useFleshmolding (ритуал на себе) / malleableRedistribute"
  },
  "elite.elitnyeArhetipy.skulptorPloti.sculpturite": {
    label: "Живые жертвенные палитры Скульптуриты создаются из Миньонов-людей. Проводит изменённый ритуал Лепки Плоти,",
    source: "Sculpturite / Скульптурит", reader: "module/combat/flesh-sculptor.mjs makeSculpturite / redistributeSculpturite; rules/flesh-sculptor-talents.mjs sculpturiteMedicaeBonus"
  },
  // ── Элитные_архетипы\Суккуб — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.sukkub.bloodDancer": {
    label: "Вооружённый Гекатрийским, Ведьминским или Суккубовским клинком либо Гекатрийским Копьём,",
    source: "Blood Dancer / Кровавый Танцор", reader: ""
  },
  "elite.elitnyeArhetipy.sukkub.leaderOfBridesOfDeath": {
    label: "Все ведьмы Культа под его командованием получают +20 на атаки по Сочленениям и дополнительный +20 на атаки по сочленениям тех,",
    source: "Leader of Brides of Death / Предводительница Невест Смерти", reader: ""
  },
  "elite.elitnyeArhetipy.sukkub.performanceOfBlades": {
    label: "После Молниеносной или Быстрой Атаки, но до броска на урон, может совершить ещё один бросок на атаку и выбрать наилучший результат.",
    source: "Performance of Blades / Представление Клинков", reader: ""
  },
  "elite.elitnyeArhetipy.sukkub.prerogativeOfStrike": {
    label: "Подвергаясь рукопашной атаке, которую может парировать, проходит тест WS−10 и при успехе наносит по противнику атаку как при контратаке.",
    source: "Prerogative of Strike / Прерогатива Удара", reader: ""
  },
  "elite.elitnyeArhetipy.sukkub.superagility": {
    label: "Пока носит Костюм Ведьмы или не носит брони вовсе, снижает урон всех видимых им атак на A.b до минимума в 1. Все короткие и длинные очереди,",
    source: "Superagility / Сверхловкость", reader: ""
  },
  "elite.elitnyeArhetipy.sukkub.thrillingSpectacle": {
    label: "Раз в битву может автоматически преуспеть в тесте на Молниеносную Атаку на 12 Успехов и, игнорируя обычные лимиты,",
    source: "Thrilling Spectacle / Захватывающее Представление", reader: ""
  },
  // ── Элитные_архетипы\Т_мный_Апостол — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.tMnyyApostol.layOnHands": {
    label: "Душа Апостола — проводник воли Хаоса в материальный мир. Возложив руки на добровольную цель, может дать ей столько Порчи,",
    source: "Lay On Hands / Возложение Рук", reader: "см. ability.layOnHands (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.tMnyyApostol.litanyOfChaos": {
    label: "Нечестивые литании наполняют паству силой Тёмных Богов. Может потратить Очко Бесчестия,",
    source: "Litany of Chaos / Литания Хаоса", reader: "см. ability.litanyOfChaos (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.tMnyyApostol.martyr": {
    label: "Истинно верующие готовы пожертвовать собой, чтобы впустить в мир посланцев Богов. Потратив полное действие на ритуальные распевы и тест For.",
    source: "Martyr / Мученик", reader: "см. ability.martyr (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.tMnyyApostol.mortalInstrument": {
    label: "Самые могущественные Апостолы напрямую проводят волю Пантеона. Раз в сессию, находясь в смертельной опасности,",
    source: "Mortal Instrument / Смертный Инструмент", reader: "см. ability.mortalInstrument (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.tMnyyApostol.truePrayer": {
    label: "Когда произносит молитвы, по ту сторону Завесы их слышат. Может потратить полудействие, чтобы пройти тест For.",
    source: "True Prayer / Истинная Молитва", reader: "см. ability.truePrayer (Sahara 1-54b9)"
  },
  // ── Элитные_архетипы\Тенеткач — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.tenetkach.coldOfDarkness": {
    label: "Пробуждает фокус Криомантии, который может изучать через трейт «Владыка Тьмы». Криомантия работает по тем же правилам, что и умбрамантия.",
    source: "Cold of Darkness / Холод Тьмы", reader: ""
  },
  "elite.elitnyeArhetipy.tenetkach.embraceOfDarkness": {
    label: "Все мандрагоры в зоне с освещением уровня Тьма получают неперегружаемый колдовской щит-купол 1−3×Daemonic персонажа.",
    source: "Embrace of Darkness / Объятия Тьмы", reader: ""
  },
  "elite.elitnyeArhetipy.tenetkach.eternalDarkness": {
    label: "Можно взять два раза. При взятии аура тьмы от трейта «Владыка Тьмы» увеличивается на его Daemonic. Взятие поднимает уровень таланта на +1,",
    source: "Eternal Darkness / Вечная Тьма", reader: ""
  },
  "elite.elitnyeArhetipy.tenetkach.stalker": {
    label: "Может развивать Psyniscience как дружественный навык и автоматически преуспевает в обнаружении через пси-чутьё существ во тьме.",
    source: "Stalker / Преследователь", reader: ""
  },
  // ── Элитные_архетипы\Тех_Ассасин — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.tehAssasin.bisection": {
    label: "Разделяет фрейм на ещё больше независимых модулей на магнитных замках. При Уклонении от атаки (не по площади) может потратить на него 2 Когн…",
    source: "Bisection / Рассечение", reader: "module/combat/tech-assassin.mjs::useBisection (кнопка Таланта: −2 ⚙, +1 Реакция Избегания)"
  },
  "elite.elitnyeArhetipy.tehAssasin.chrysalis": {
    label: "Аркано-механические репликаторы в головном модуле восстанавливают фрейм даже из одной головы.",
    source: "Chrysalis / Куколка", reader: "module/combat/tech-assassin.mjs::useChrysalis (кнопка: тест T+0, Regeneration 2 в лечение или отращивание; копилка — rules/tech-assassin.mjs::chrysalisProgress)"
  },
  "elite.elitnyeArhetipy.tehAssasin.cranialMantle": {
    label: "Участок Кибер-Мантии подсоединяется напрямую к головному мозгу вместо спинного. Может установить два своих механодендрита на голову вместо т…",
    source: "Cranial Mantle / Черепная Мантия", reader: "module/rules/tech-assassin.mjs::usableDendrites (без торса в деле 2 головных мехадендрита)"
  },
  "elite.elitnyeArhetipy.tehAssasin.disjoint": {
    label: "Отсечённые (но не уничтоженные) конечности всё ещё подчиняются командам. Могут совершать действия и атаки по правилам Multiple Arms,",
    source: "Disjoint / Разделение", reader: "module/combat/tech-assassin.mjs::useDisjoint (кнопки отсоединить/присоединить, −1 ⚙ за присоединение)"
  },
  "elite.elitnyeArhetipy.tehAssasin.modularAutonomy": {
    label: "Каждый модуль фрейма самодостаточен. Может игнорировать Критические Эффекты и урон от ранений в конечность или торс, отсоединяя их.",
    source: "Modular Autonomy / Модульная Автономия", reader: "module/combat/tech-assassin.mjs::useModularAutonomy (кнопка) + rules/tech-assassin.mjs::frameSizeShift → rules/character/movement.mjs (Размер −2 без торса)"
  },
  "elite.elitnyeArhetipy.tehAssasin.scorpio": {
    label: "Когда обе ноги отсоединены, выпускает снизу торса длинное хребтоподобное жало. Уменьшает Размер на 1 и получает Трейт Parasite,",
    source: "Scorpio / Скорпион", reader: "module/rules/tech-assassin.mjs::frameSizeShift → rules/character/movement.mjs (Размер −1 без обеих ног); кнопка useScorpio"
  },
  // ── Элитные_архетипы\Укротитель — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.ukrotitel.barghesi": {
    label: "Получает возможность приобретать необученных Бхаргези как предмет R4, обученных как R5. Бхаргези считается для Укротителя Высшим Миньоном.",
    source: "Barghesi / Бхаргези", reader: ""
  },
  "elite.elitnyeArhetipy.ukrotitel.clawedFiend": {
    label: "Получает возможность приобретать необученных Когтистых Дьяволов как предмет R3, обученных как R4.",
    source: "Clawed Fiend / Когтистый Дьявол", reader: ""
  },
  "elite.elitnyeArhetipy.ukrotitel.hellspider": {
    label: "Получает возможность приобретать необученных Адских Пауков как предмет R2, обученных как R3.",
    source: "Hellspider / Адский Паук", reader: ""
  },
  "elite.elitnyeArhetipy.ukrotitel.khymera": {
    label: "Получает возможность приобретать необученных Кхимер как предмет R3, обученных как R4. Кхимера считается для Укротителя Средним Миньоном.",
    source: "Khymera / Кхимера", reader: ""
  },
  "elite.elitnyeArhetipy.ukrotitel.unusualAnimals": {
    label: "Может считать Миньонов Людей, Машин и Демонов за Зверей, сломив их волю. Механикум и Тираниды удваивают свой W.b против пыток персонажа,",
    source: "Unusual Animals / Необычные Звери", reader: ""
  },
  // ── Элитные_архетипы\Чемпион_Терминатор — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.chempionTerminator.anointed": {
    label: "Раз в Раунд может без траты Реакции парировать атаку по дружественному персонажу в 1м от него, или получить попадание вместо него.",
    source: "Anointed / Помазанник", reader: "module/combat/terminator-talents.mjs::useAnointed → метка anointedShield, combat/damage.mjs::_rollActiveShield (+35); парирование за союзника в 1 м без Реакции, раз в Раунд — кнопка «Помазанник» на карточке атаки (module/combat/bodyguard.mjs::anointedFor, module/rules/terminator-talents.mjs::anointedParryTokens → module/combat/defense.mjs::_performParry freeReaction; Sahara 586-8aaf)"
  },
  "elite.elitnyeArhetipy.chempionTerminator.atramentar": {
    label: "Убив противника в ближнем бою, может потратить Реакцию или ещё не использованную Атаку другой рукой,",
    source: "Atramentar / Атраментар", reader: "module/combat/terminator-talents.mjs::useAtramentar (активация до конца сцены → Fear 3 записью «Когда включено»); свидетели — atramentarWitnessDocs: враги, что воспринимают Терминатора по rules/perception.mjs (стены, свет, дым, сектор, особые чувства), плюс выцеленные (T) нажимающим"
  },
  "elite.elitnyeArhetipy.chempionTerminator.deathShroud": {
    label: "Если вооружён древковым оружием в двуручном хвате, может за полное действие совершить Стандартную Базовую атаку по всем противникам в радиус…",
    source: "Death Shroud / Саван Смерти", reader: "module/combat/terminator-talents.mjs::useDeathShroud"
  },
  "elite.elitnyeArhetipy.chempionTerminator.devourer": {
    label: "Совершая Напролом, может проноситься сквозь укреплённые стены и игнорирует Трудный Ландшафт.",
    source: "Devourer / Поглотитель", reader: "module/combat/grapple.mjs::grappleSize → rules/terminator-talents.mjs::devourerGrappleSize; combat/devourer.mjs (действие движения «Таран», devourerDamageSection) → combat/bulldoze.mjs, combat/knockdown.mjs, combat/movement-terrain.mjs"
  },
  "elite.elitnyeArhetipy.chempionTerminator.justaerin": {
    label: "Уменьшает штраф за атаки с двух рук на 10, если вооружён винтовкой и рукопашным оружием (считается сам). Вручную: считается двумя персонажами в численном перевесе; винтовки как пистолеты и тяжёлое как винтовки для стрельбы в рукопашной.",
    source: "Justaerin / Юстаэринец", reader: "module/rules/dual-wield.mjs — dualWieldMods (−10 к парному штрафу на паре винтовка + рукопашное)"
  },
  "elite.elitnyeArhetipy.chempionTerminator.lernean": {
    label: "Не получает штрафов к Stealth от брони. Не страдает от уменьшенного угла обзора от брони и может перебрасывать тесты Awareness на обнаружени…",
    source: "Lernean / Лернеец", reader: "module/rules/lernean.mjs → sheets/attack/mods.mjs, combat/attack.mjs, sheets/actor-sheet.mjs"
  },
  "elite.elitnyeArhetipy.chempionTerminator.phoenician": {
    label: "Если вооружён древковым оружием в двуручном хвате, может совершать Прыжок или Вольт и не получает обычного штрафа −10 к Уклонению.",
    source: "Phoenician / Фениксиец", reader: "module/sheets/attack/dialog.mjs (Обратный Удар) → rules/terminator-talents.mjs::phoenicianMainProfile"
  },
  "elite.elitnyeArhetipy.chempionTerminator.tyranthikos": {
    label: "Уменьшает штраф за стрельбу из любой пары стрелкового оружия на 10, в т.ч. двух тяжёлых. Две тяжёлые, одна цель Размера 2+, попали обе — +2d10 Dmg первому попаданию второй атаки. Укрытия теряют 1d10 AP вместо 1.",
    source: "Tyranthikos / Тирантикос", reader: "module/rules/dual-wield.mjs — dualWieldMods (−10 к парному штрафу на паре стрелкового, кроме метательного); module/rules/dual-wield-talents.mjs — tyranthikosSecondAttackDice → module/sheets/attack/dialog.mjs → module/combat/attack.mjs (+2d10 первому попаданию второй руки; первую руку могут перебросить уже после второй — карточки пары связаны dualPairId, попадание первой берётся по её ПОСЛЕДНЕЙ карточке (rules/dual-wield-talents.mjs::firstHandHitNow), кнопка «Пересчитать по первой руке» на карточке второй (module/hooks.mjs) добавляет/снимает кубы, переигрывая ту же карточку — урон на ней бросается заново); module/combat/damage.mjs — износ Укрытий 1d10 (по имени Таланта)"
  },
  // ── Элитные_архетипы\Чернокнижник — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.chernoknizhnik.cannibalMage": {
    label: "Ритуальный каннибализм позволяет поглотить остатки души жертвы для усиления манифестаций. За полное действие может съесть глаз, кусок мозга,",
    source: "Cannibal Mage / Маг-Каннибал", reader: "module/combat/warlock.mjs::useCannibalMage / warlockAfterManifest; rules/warlock-talents.mjs::darkArtsGate"
  },
  "elite.elitnyeArhetipy.chernoknizhnik.finalEcho": {
    label: "Растягивает энергию жертвоприношения, придавая колдовству гибкость истинного псайкера. После манифестации психосилы с Путём Жертва,",
    source: "Final Echo / Последнее Эхо", reader: "module/combat/warlock.mjs::warlockAfterManifest (Путь «Жертва» → darkArtsFree)"
  },
  "elite.elitnyeArhetipy.chernoknizhnik.highRitualist": {
    label: "Глубокое понимание оккультных механизмов позволяет подчинять Эмпиреи силой чистого разума. Может использовать I вместо W и P в психотестах.",
    source: "High Ritualist / Высший Ритуалист", reader: "module/rules/warlock-talents.mjs::highRitualistKey → sheets/tabs/psychic.mjs::resolvePsyCastAttr"
  },
  "elite.elitnyeArhetipy.chernoknizhnik.interpreter": {
    label: "Способен освоить даже экзотические психосилы. Может обучаться редким дисциплинам у псайкеров и при обучении у псайкеров получает Преимущество на все тесты Транскрипции.",
    source: "Interpreter / Интерпретатор", reader: "module/combat/warlock.mjs::useTranscription (Преимущество); запрета на редкие дисциплины в системе нет"
  },
  "elite.elitnyeArhetipy.chernoknizhnik.listener": {
    label: "Частично трансмутирует свою душу, открывая её течениям Варпа. Может использовать Пси-Чутьё как псайкер.",
    source: "Listener / Слушающий", reader: "module/combat/warlock.mjs::useListener (кнопка Таланта)"
  },
  "elite.elitnyeArhetipy.chernoknizhnik.silentStudent": {
    label: "Способен собрать эхо психосилы в формулу для своих инкантаций. После 8 ч изучения места, где недавно проходила манифестация психосилы,",
    source: "Silent Student / Тихий Ученик", reader: "module/combat/warlock.mjs::useSilentStudent (кнопка Таланта)"
  },
  "elite.elitnyeArhetipy.chernoknizhnik.warpDancer": {
    label: "Позволяет фокусировать энергии Варпа сложными пассами и стойками, подобно боевым искусствам.",
    source: "Warp Dancer / Варп-Танцор", reader: "module/rules/warlock-talents.mjs::darkArtsGate/warpDanceOutcome → combat/psyker-elite-hooks.mjs::eliteManifestRoll"
  },
  // ── Элитные_архетипы\Чумной_Десантник — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.chumnoyDesantnik.bileSpit": {
    label: "Кислота Бетчера проедает решётку респиратора. Может плеваться кислотой, не снимая шлема; плевок +1d5 урона +1 Pen.",
    source: "Bile Spit / Жёлчный Плевок", reader: "module/combat/plague-marine.mjs::bileSpitPenBonus, module/combat/plague-marine.mjs::plagueMarineOnDamage, module/combat/attack.mjs (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.chumnoyDesantnik.blessedWithPus": {
    label: "Густая гниль сочится из пор и трещин брони, покрывая слоем скользкой жижи. Противники получают Помеху на все тесты Захвата против него.",
    source: "Blessed with Pus / Благословенный Гноем", reader: "module/combat/plague-marine.mjs::blessedTouch, module/combat/plague-marine.mjs::plagueMarineOnDamage (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.chumnoyDesantnik.gloriousRust": {
    label: "Снаряжение выглядит ржавым, но благословение Дедушки укрепляет качественные вещи. Считает все не мистические предметы Poor.Q как Good.",
    source: "Glorious Rust / Славная Ржавчина", reader: "module/combat/plague-marine.mjs::gloriousRustClock (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.chumnoyDesantnik.plagueGardener": {
    label: "Научился лучше контролировать испускаемую заразу. Используя любую способность, вызывающую заражение, может выбрать,",
    source: "Plague Gardener / Чумной Садовник", reader: "module/combat/plague-marine.mjs::infectVictims (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.chumnoyDesantnik.rotsmith": {
    label: "Гниль Нургла из трещин брони заражает даже мёртвую плоть и металл. За 5 минут может заразить любой нож или отрубленную голову Гнилью Нургла;",
    source: "Rotsmith / Кузнец Гнили", reader: "module/combat/plague-marine.mjs::startRotsmith, module/combat/plague-marine.mjs::rotsmithClock (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.chumnoyDesantnik.walkingWasteland": {
    label: "Кровь и ошмётки некротической плоти оскверняют землю. Получив непоглощённый урон в бою, заражает всё поле боя вокруг (до 1 гектара);",
    source: "Walking Wasteland / Ходячая Пустошь", reader: "module/combat/plague-marine.mjs::processWastelandRequest, module/regions/wasteland-zone.mjs (Sahara 1-54b9)"
  },
  // ── Элитные_архетипы\Чумной_Монах — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.chumnoyMonah.feverStance": {
    label: "Доведя техники боя до совершенства, монах вплетает удары кулаками в свои атаки, больше не полагаясь на живительную силу паразитов.",
    source: "Fever Stance / Стойка Горячки", reader: "module/combat/plague-monk.mjs useFeverStance (кнопка Таланта, раз в Ход)"
  },
  "elite.elitnyeArhetipy.chumnoyMonah.gluttony": {
    label: "Ритуальным жертвоприношением и усиленной медитацией достигает нового уровня взаимопонимания с паразитами внутри.",
    source: "Gluttony / Чревоугодие", reader: "module/rules/plague-monk-talents.mjs feverState/feverRestorePlan (excessCap = 2 × копий)"
  },
  "elite.elitnyeArhetipy.chumnoyMonah.longHandOfCorrosion": {
    label: "Порченная плоть монаха служит лучшим проводником силы паразитов, позволяя им защищать его даже от атак издали,",
    source: "Long Hand of Corrosion / Длинная Рука Коррозии", reader: "module/combat/putrescence.mjs::putrescenceOffer (hasLongHandOfCorrosion — и стрелковое)"
  },
  "elite.elitnyeArhetipy.chumnoyMonah.putridClarity": {
    label: "Медитируя над природой жизни и смерти, монах глубже проникает в тайны ядов и полнее раскрывает смертоносный потенциал своих паразитов.",
    source: "Putrid Clarity / Гнилостное Просвещение", reader: "module/combat/attack.mjs (poisonBestOfTwo) → combat/weapon-properties.mjs data-wp-best-of-two → hooks.mjs _applyWeaponPropEffect"
  },
  "elite.elitnyeArhetipy.chumnoyMonah.trueRot": {
    label: "Глубокое понимание природы болезни и разложения раскрывает полный потенциал трупных ядов.",
    source: "True Rot / Истинная Гниль", reader: "module/combat/attack.mjs (trueRot) → combat/weapon-properties.mjs data-wp-true-rot → hooks.mjs _applyWeaponPropEffect; combat/plague-monk.mjs useTrueRotRad"
  },
  "elite.elitnyeArhetipy.chumnoyMonah.wormListener": {
    label: "Прислушиваясь к шёпоту паразитов внутри, монах способен избрать лучшие части жертвы и отложить их на будущее. Потратив 7 минут над трупом,",
    source: "Worm Listener / Слушающий Червей", reader: "module/combat/plague-monk.mjs cutWormPouch/eatWormPouch"
  },
  // ── Элитные_архетипы\Шумовой_Десантник — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.shumovoyDesantnik.dirgeOfDespair": {
    label: "Оружие издаёт протяжный низкий вопль грядущих пыток. До начала следующего Хода может дать своему звуковому оружию свойство Concussive(3),",
    source: "Dirge of Despair / Песнь Отчаянья", reader: "module/combat/noise-marine.mjs::toggleDirgeOfDespair/dirgeAffects, module/combat/attack.mjs (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.shumovoyDesantnik.distilledTorment": {
    label: "Убив звуковым оружием обладающее душой существо, может потратить Реакцию, чтобы обратить его плоть в сверкающую пыль.",
    source: "Distilled Torment / Дистиллированная Мука", reader: "module/combat/distilled-torment.mjs (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.shumovoyDesantnik.nectarOfTheGods": {
    label: "Развил ультимативную зависимость и сопротивляемость к стимуляторам. Иммунен к пост-эффектам наркотиков.",
    source: "Nectar Of The Gods / Нектар Богов", reader: "module/combat/noise-marine.mjs::nectarOfTheGodsOnDose, module/sheets/tabs/drugs.mjs (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.shumovoyDesantnik.painIsPleasure": {
    label: "Прикосновение лезвия или пули вызывает всплеск экстаза. Получив не поглощённый урон, снимает 1 Усталости и получает +10 на все тесты до конц…",
    source: "Pain Is Pleasure / Боль Это Наслаждение", reader: "module/combat/noise-marine.mjs::painIsPleasureOnDamage, module/rules/noise-marine.mjs (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.shumovoyDesantnik.singForMe": {
    label: "Крики боли — музыка для персонажа. Может потратить 15 минут на пытку беспомощной или сдавшейся жертвы (Interrogate+0 vs W+0).",
    source: "Sing For Me! / Спой Мне!", reader: "module/combat/noise-marine.mjs::resolveSingForMe (Sahara 1-54b9)"
  },
  "elite.elitnyeArhetipy.shumovoyDesantnik.sweetCacophony": {
    label: "Звуковые усилители на броне пропитываются его душевной порчей. Может использовать Грозный Вопль до Cor.b раз за бой, а не только один раз.",
    source: "Sweet Cacophony / Сладкая Какофония", reader: "module/combat/dread-wail.mjs::dreadWailMax (wdbc-sk8s)"
  },
  "elite.elitnyeArhetipy.shumovoyDesantnik.wallOfDiscord": {
    label: "За полудействие может потратить Очко Бесчестия, чтобы выпустить стену хаотического звука в радиусе Cor.b×2 м.",
    source: "Wall of Discord / Стена Диссонанса", reader: "module/combat/noise-marine.mjs::applyWallOfDiscord (Sahara 1-54b9)"
  },
  // ── Элитные_архетипы\Электрожрец — Элитный Архетип/подсистема, книжно проверено в Фазе 1, ниже — Фаза 2 (все триггерные/активные, capability-документация) ──
  "elite.elitnyeArhetipy.elektrozhrets.conduitMarch": {
    label: "Обращаясь к литаниям Проводниковых Войн, наполняет тело мотивирующей силой. Может тратить по 1 Когниции, чтобы: получить +½W.b (окр.",
    source: "Conduit March / Проводниковый Марш", reader: "module/combat/electropriest.mjs::useConduitMarchSpeed/useConduitMarchRise (кнопки)"
  },
  "elite.elitnyeArhetipy.elektrozhrets.motiveSight": {
    label: "Чувствуя потоки энергии в нервах и проводах, поражает врагов без промаха. Атакуя живые существа или машины,",
    source: "Motive Sight / Мотивное Зрение", reader: "module/rules/electropriest.mjs::motiveSightApplies/motiveSightRules → sheets/attack/mods.mjs"
  },
  "elite.elitnyeArhetipy.elektrozhrets.voltagheistBlast": {
    label: "Щит накапливает статическое электричество при движении и разряжается всплеском. Совершая Натиск с Voltagheist Shield в Процессах,",
    source: "Voltagheist Blast / Вольтагейст Взрыв", reader: "module/combat/electropriest.mjs::useVoltagheistBlast (кнопка: 3 заряда, 1d10+W.b E(El) токенам в радиусе ½W.b); Отскок — Банк Уклонения"
  },
  "elite.elitnyeArhetipy.elektrozhrets.voltagheistBubble": {
    label: "Щит генерирует сферический кокон, задерживающий воздух. Имея в Процессах Voltagheist Shield,",
    source: "Voltagheist Bubble / Вольтагейст Пузырь", reader: "module/combat/electropriest.mjs::useVoltagheistBubble (метка) → rules/electropriest.mjs::bubbleProtects → rules/vacuum.mjs::vacuumApplies"
  },
  "elite.elitnyeArhetipy.elektrozhrets.voltaicAbsorption": {
    label: "Чувствуя биение мотивирующей силы врагов, может втягивать часть покидающей их тела энергии.",
    source: "Voltaic Absorption / Вольтаическое Поглощение", reader: "module/combat/electropriest.mjs::useVoltaicAbsorption (кнопки: заряд → W.b аблативных Ран щиту; +1 за Оглушение/убийство Люминен)"
  },
  "elite.elitnyeArhetipy.elektrozhrets.voltaicConfluence": {
    label: "Свивая электрические поля щита в направляющие потоки, лучше контролирует молнии и дуги. Когда имеет Аблативные Раны на Вольтагейст Щите,",
    source: "Voltaic Confluence / Вольтаическое Слияние", reader: "module/combat/electropriest.mjs::voltaicConfluenceReroll → sheets/tabs/tech.mjs (переброс активации и урона Люминен за 1 аблативную Рану щита)"
  },
  // ── Черты: packs-src/traits — Фаза 2, capability-документация ──
  "trait.possession": {
    label: "Атака Одержимостью (wdbc-q267, вариант «а» по решению Сергея 26.09.2026): кнопка на Трейте сама бросает W+0 атакующего и жертвы (текущая цель, не далее W.b м), копит счёт Успехов на флаге атакующего; +5 — вселение (контроль над телом через rules/actor-control.mjs, ActiveEffect +10 S/+10 T, +1d10+3 Ран на хосте), −5 — отпор (1d10 непоглощаемого урона, запрет на эту жертву 24 ч игрового времени). Unnatural W атакующего не даёт «ничьей» при проигрыше. Вторая кнопка — выход: снимает бонусы, возвращает контроль, выжившему хосту 3d10 урона каждой Характеристике и 1d10 Порчи. НЕ смоделировано: подмена I/P/W и WS/BS хоста значениями демона; «урон восстанавливается в 12 раз медленнее» — только текстом.",
    source: "Трейт: Possession / Одержимость",
    reader: "module/apps/possession-attack.mjs (attemptPossessionAttack, leavePossessionHost), module/rules/possession-attack.mjs (possessionStep, possessionBarredRemaining, possessionInRange)"
  },
  "trait.ablativePlating": {
    label: "При полном запасе любой непоглощённый урон уменьшается до 1.",
    source: "Ablative Plating / Аблативное Бронирование", reader: "module/rules/mount.mjs ablativeDamage() — module/combat/damage.mjs, module/combat/vehicle.mjs (по имени Черты, не по флагу)"
  },
  "trait.abominablePhysiology": {
    label: "Нага (не путать с «Отвратной Физиологией» Чумного Десантника — trait.elitnyeArhetipy.chumnoyDesantnik.abominablePhysiology). Реализовано записями Черты: иммунитет к ядам (poison.immune + kind:\"condition\" immunity Отравления), к пост-эффектам и зависимости (drugs.afterEffectAddictionImmune), лечение как Космодесантник (healing.astartes), +1 Рана в сутки (healing.extraWoundDaily), тест T+0 на Кровотечение в начале Хода (bleeding.selfStanchTurnStart). Не смоделировано: яды «через еду» отдельно от препаратов — такого пути в системе нет, яд в еде применяется той же кнопкой препарата",
    source: "Abominable Physiology / Изуверская Физиология",
    reader: "см. возможности poison.immune, drugs.afterEffectAddictionImmune, healing.astartes, healing.extraWoundDaily, bleeding.selfStanchTurnStart (packs-src/traits/Abominable_Physiology…json)"
  },
  "trait.adaptiveVenom": {
    label: "Укус 1d10 вместо 1d5 (bite.venomD10). Кнопка «Сменить яд в клыках» (kind:\"script\"): яд из компендиума Химии с вектором рана/инъекция/еда, Редкость ≤2/3/4 за 1/3/5 Очков Бесчестия — одна доза на листе, применяется к укушенной цели кнопкой препарата. Не смоделировано: автоприменение дозы к цели укуса — у Укуса в Борьбе нет шага «применить эффект к цели», доза идёт отдельной кнопкой",
    source: "Adaptive Venom / Адаптивная Отрава",
    reader: "module/rules/naga-traits.mjs (venomBiteDamage, adaptiveVenomCandidates); module/apps/naga-traits.mjs::useAdaptiveVenom (помощник apps/item-script.mjs)"
  },
  "trait.adaptiveXenos": {
    label: "В людском облике (шлем/капюшон + не-эльдарская броня/плащ >70%) и на Низком Готике — нет штрафов на общение с людьми.",
    source: "Adaptive Xenos / Адаптивный Ксенос", reader: "module/rules/warp-gifted.mjs (warpGiftedRating, warpGiftedPowers, warpGiftedCastOpts), module/combat/warp-gifted.mjs::useWarpGifted (кнопка Черты), module/sheets/tabs/psychic.mjs::executePsychotest (opts.warpGifted: без Феноменов и без потолка тPR)"
  },
  "trait.adroit": {
    label: "Выбирает одну Характеристику (кроме Inf и Cor): все успешные тесты на неё (в т.ч. навыки через неё) получают +1 Успех. Реализовано: выбор — диалогом при получении Черты (флаг adroitChar на ней), +1 Успех — тесты Навыков/Характеристик с листа, Страх, верховые, атака WS/BS, Уклонение (A), Парирование (WS). Не покрыто: прочие частные броски со своим подсчётом степени (Захват, приёмы, тесты техники и т.п.) — там бонус считает игрок.",
    source: "Adroit / Искусный",
    reader: "module/apps/adroit.mjs (isAdroitTrait — хук createItem, выбор); module/rules/adroit.mjs adroitDegreeBonus ← rules/kind-outcome.mjs, combat/attack.mjs, combat/defense.mjs"
  },
  "trait.alchemMonster": {
    label: "×2 длительность наркотиков/ядов на себе (Наркотики и Яды Химии) и ×2 недельный лимит доз на листе; успешные тесты против яда (Toxic) и Зависимости перебрасываются один раз сами. НЕ сделано: недельного счётчика принятых доз в системе нет вовсе; яд вне Химии и Toxic (укус/газ без предмета) своего теста не имеет — перебрасывать нечего.",
    source: "Alchem Monster / Алхимическое Чудовище",
    reader: "module/rules/replicant.mjs (alchemDurationFactor/alchemDoseLimit/mustRerollSuccess) — sheets/tabs/drugs.mjs (applyDrug, rollAddictionTest), hooks.mjs (_applyWeaponPropEffect, poisoned), sheets/sheet-helpers.mjs (_buildAddictions)"
  },
  "trait.alluringPresence": {
    label: "Все враги получают штраф −10 на Избегания против атак демона.",
    source: "Alluring Presence / Чарующее Присутствие", reader: "запись Конструктора в паке Черты: capability defence.enemyEvasionPenalty (rules/alluring-presence.mjs → combat/defense.mjs)"
  },
  "trait.allTerrain": {
    label: "Нет верхового штрафа −20 на трудный и опасный ландшафт.",
    source: "All-Terrain / Вездеход", reader: "module/combat/mount.mjs (диалог Трудного Ландшафта скакуна: верховой штраф −20 обнуляется) — по имени Черты скакуна"
  },
  "trait.amorphous": {
    label: "−SPD; иммунитет к путам; легко вырывается из Борьбы.",
    source: "Amorphous / Аморфный", reader: "записи Конструктора в паке Черты: weaponPropertyImmunity.snare, movement.walkHalved (rules/character/movement.mjs), grapple.autoEscape (combat/grapple.mjs attemptAutoEscape). Смена Размера раз в Ход: size.amorphousShift (apps/amorphous-size.mjs)"
  },
  "trait.amphibious": {
    label: "Дышит под водой; перебрасывает Плавание.",
    source: "Amphibious / Амфибия", reader: "запись Конструктора в паке Черты: kind:reroll (Плавание = Athletics). Дыхание под водой не моделируется — ГМ вручную"
  },
  "trait.autoStabilized": {
    label: "Тяжёлое оружие без штрафов; всегда «закреплён».",
    source: "Auto-Stabilized / Авто-Стабилизированный", reader: "запись Конструктора в паке Черты: capability weapon.autoBraced → module/combat/brace-weapon.mjs isBraced (читают окно атаки sheets/attack/mods.mjs и лист)"
  },
  "trait.aversionToOrder": {
    label: "Навыки групп Lore и Trade враждебны (сильнее «всегда Дружественных»); без брифингов, Combat Formation и Iron Discipline; каждая бионика/кибернетика −2 Раны и −5 T.",
    source: "Aversion to Order / Отвращение к Порядку",
    reader: "записи Черты: override склонности (module/rules/aptitude-overrides.mjs, приоритет — module/rules/advance-category.mjs::skillAdvanceCat) + order.rejectsBionics/order.noBriefing/order.noFormationTalents"
  },
  "trait.aThousandSongs": {
    label: "При провале теста крафта — за Очко Судьбы вместо этого преуспеть на F.b успехов. Игнорирует требования по характеристикам для Миньонов-машин…",
    source: "A Thousand Songs / Тысяча Песен", reader: "ПРАВИЛО СТОЛА до задачи Sahara 32-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.barefoot": {
    label: "Без обуви: +20 и переброс Stealth для бесшумного передвижения и тестов Трудного Ландшафта.",
    source: "Barefoot / Босоногий",
    // Имя как Возможность не выдаётся: Черта несёт четыре записи testMod/reroll
    // с условием when.predicates.wearsFootwear:false, ключ здесь — справка.
    reader: "записи Конструктора на Черте (testMod/reroll, области skill:stealth и terrain) под условием module/rules/predicates.mjs wearsFootwear(); тест Ландшафта — module/combat/movement-terrain.mjs::_resolveDifficultTerrain. Текстом: хождение по камням/стеклу, обувь в экстремальном климате"
  },
  "trait.bestial": {
    label: "Авто Survival; не использует сложные действия.",
    source: "Bestial / Зверь", reader: "packs-src Bestial: testMod modValueMode:\"autoSuccess\" (rules/item-rules.mjs → resolve-test.mjs → sheets/actor-sheet.mjs::autoSuccessChecked) и kind:\"script\" на панели → combat/trait-test.mjs::rollTraitTest"
  },
  "trait.bite": {
    label: "Естественное оружие: Укус 1d5+X R, Reinforced, Tearing — только в Борьбе (при втором источнике укуса — и обычной атакой).",
    source: "Bite / Укус (X)", reader: "module/apps/mechanics.mjs (kind:\"integralAttack\" → buildIntegralAttackData, X из рейтинга — module/rules/integral-rating.mjs, wdbc-o368c); скрытие из HUD/БОЙ — grappleOnlyHidden()"
  },
  "trait.bladesX": {
    label: "Свободным действием — попадание с профилем X по врагу на пути.",
    source: "Blades (X) / Лезвия (X)", reader: "module/combat/mount.mjs showBladesDialog() — кнопка на module/sheets/tabs/mount-panel.mjs (только скакуны)"
  },
  "trait.blind": {
    label: "Перманентно Ослеплён.",
    source: "Blind / Слепой", reader: "запись Конструктора в паке Черты: kind:condition apply «Ослеплён» (apps/mechanics.mjs, при получении Черты). Снятое вручную Состояние само не возвращается"
  },
  "trait.bloodForTheBloodGod": {
    label: "Убив живое существо или изгнав другого демона, демон получает +2 ко всему рукопашному урону (складывается, до максимума +8) до конца боя.",
    source: "Blood for the Blood God / Кровь Богу Крови", reader: "запись Конструктора в паке Черты: capability damage.bloodForTheBloodGod (combat/demon-god-traits.mjs). Не смоделировано: изгнание демона как убийство; кровь и трупы не считаются трудным ландшафтом"
  },
  "trait.blunted": {
    label: "Реализовано (wdbc-j8cn): на карточке удачной манифестации против Затупленной цели — строка «пройдите Psyniscience −10×X (Порог N)», с Warp Sight — Awareness +20−10×X; при Провале цель игнорирует эффект. Психострельба без Warp Weapon строки не даёт (книга). X — Черта Blunted или Подавляющее поле друкхарийской брони (что больше). НЕ смоделировано: сам тест не бросается кнопкой и эффект силы не отменяется автоматически; снижение получаемой Порчи на X и потеря Черты при Daemonic/Psyker и т.п.",
    source: "Blunted / Затупленный (X)", reader: "module/rules/blunted.mjs — bluntedCasterTest; module/sheets/tabs/psychic.mjs (bluntedSection карточки манифестации)"
  },
  "trait.boneHead": {
    label: "Импланты интеллекта (с оговорками).",
    source: "BONE-Head / Костеголов", reader: "module/rules/library/ogryn.mjs + module/combat/bone-head.mjs (тест Int, Haywire, ступор)"
  },
  "trait.braggingWealth": {
    label: "+15 на оценку ценности, поиск трофеев и взлом замков. При провале поиска ценностей — находит 1d5+1 расходников. До I.",
    source: "Bragging Wealth / Бахвальное Богатство", reader: "записи Конструктора в паке Черты: kind:testMod (skill commerce/awareness/security, +15, галочки в окнах тестов — module/rules/item-rules.mjs). Не смоделировано: расходники при провале, Удобная разгрузка"
  },
  "trait.brutalCharge": {
    label: "+X урона при Натиске или Верховой Атаке.",
    source: "Brutal Charge / Брутальный Натиск (X)", reader: "module/combat/attack.mjs brutalChargeDamageBonus() — гейт baseIsCharge || baseIsMountedAttack (module/rules/melee-base.mjs)"
  },
  "trait.brutePhysiology": {
    label: "+15 Ран; штрафы на немодифицированное оружие. Зонтичная запись: реальные возможности — brutePhysiology.passiveRegen / .bleedingNoDeath / .shakeOffStun и weapons.ogryn.",
    source: "Brute Physiology / Физиология Громилы", reader: "module/rules/ogryn-fit.mjs ogrynAttackPenalty() (−10/−20), module/combat/ogryn-weapon-break.mjs (слом 1–3), module/combat/ogryn-regen.mjs, module/combat/condition-ticks.mjs; тесты test/rules/ogryn-*.test.mjs"
  },
  "trait.burrower": {
    label: "Роет тоннели со скоростью SPD×X.",
    source: "Burrower / Бурильщик (X)", reader: "module/rules/flight-speed.mjs::burrowSpeedOf → sheets/character-context.mjs (movementBurrowSpd, строка «Рытьё» на вкладке БОЙ)"
  },
  "trait.chaosPsyker": {
    label: "В расчёте психической силы считается Несвязанным (Черта Архетипа Ведьма). Трейт Psyker, PR3 и +3d5 Cor — строки самого Архетипа, не этой Черты (в книге Черта их не даёт). Реализовано без возможности: Возможность данными не выдаётся: «Несвязанный» ставит сам Архетип — system.psykerClass → system.psyker.class при выборе (module/apps/archetypes.mjs::applyArchetype, module/apps/character-wizard.mjs::_finishArchetypeStep). Психосилы читают system.psyker.class (module/sheets/tabs/psychic.mjs). Ручная смена Природы Дара на листе не запрещена — Ведьма может стать, например, демоническим псайкером позже по сюжету.",
    source: "Chaos Psyker / Псайкер Хаоса", reader: "РЕАЛИЗОВАНО (Sahara 32-dbc-114): механика — записи Конструктора на Черте в паке и их читатели; что сделано и что остаётся вручную — в notes Черты"
  },
  "trait.cleverHands": {
    label: "Умелые Руки: +15 на тесты Крафта, ремонта и обслуживания, требующие тонкой работы, +30 в экстремальных ситуациях. Галочки +15/+15 в диалоге Ремесла/Технологии/Безопасности — правила module/rules/library/squat.mjs (по Черте, не по флагу); Расклин (экстремальная ситуация по книге) — +30 сам. Мастерская (окно Крафта) бонус не видит — отдельная задача.",
    source: "Clever Hands / Умелые Руки",
    reader: "module/rules/squat-traits.mjs cleverHandsClearJamBonus() — module/combat/clear-jam.mjs::rollClearJam"
  },
  "trait.clovenOne": {
    label: "+20 на тесты Трудного Ландшафта; Leap Up, Jumper, Preternatural Speed, Sprint, Tireless, Steady Footwork — дружественные.",
    source: "Cloven One / Копытный",
    reader: "записи Черты: «Модификатор теста» области terrain (module/combat/movement-terrain.mjs, ctx.terrain) + override склонности Талантов (module/rules/aptitude-overrides.mjs)"
  },
  "damage.bestOfTwoVsSurprised": {
    label: "Урон рукопашных атак по застигнутой Врасплох цели бросается дважды, берётся лучший",
    source: "Культура Бранителей (XIX, Основная книга, «Легионы»): правило legion.culture.revilers.surprisedDamage",
    reader: "module/combat/attack.mjs (revilersBestDamage → двойной бросок урона, как у Артиллерии)"
  },
  "trait.coldKiller": {
    label: "Экстремальный Урон: d5 Критического Результата бросается дважды, берётся больший (книга — «выбирает один»; выбор меньшего кнопкой не предусмотрен). Работает на любом пути урона, где известен атакующий: оружие, психосилы, техночудеса, Орда, выхватывание, сквозной прострел.",
    source: "Cold Killer / Хладнокровный Убийца",
    reader: "module/rules/cold-killer.mjs (COLD_KILLER), module/combat/attack.mjs::rollExtremeDamage (второй бросок, как у Оппортуниста)"
  },
  "trait.constrictor": {
    label: "Хвост держит в Захвате как пара рук, руки Наги свободны; +20 на тесты Athletics в Захвате и Борьбе; урон «Заломить» хвостом — с S.b хвоста (Unnatural S (6)). Возможность grapple.constrictorTail",
    source: "Constrictor / Удав",
    reader: "module/combat/grapple.mjs (attackerHoldFields, constrictorAthleticsBonus, _resolveWrenchSuccess); module/rules/hands.mjs::grappleHandsUsed"
  },
  "trait.couldnTHurt": {
    label: "В начале сессии находит 1d5+P.b расходников. +20 на поиск ценного/спрятанного у погибших. Обычно недоступны Кабал/Культ/Ковен.",
    source: "Couldn't Hurt / Не Помешает", reader: "запись Конструктора в паке Черты: kind:testMod (skill awareness, +20, галочка). Не смоделировано: расходники в начале сессии"
  },
  "trait.crawler": {
    label: "Нет штрафов за трудный ландшафт.",
    source: "Crawler / Ползун", reader: "запись Конструктора в паке Черты: kind:terrainIgnore (нет штрафов Трудного Ландшафта)"
  },
  "trait.darkSeer": {
    label: "Демонолог может использовать I вместо W или W вместо I в тестах ритуалов; тест на «правильной» Характеристике — с Преимуществом. Реализовано в диалоге «Провести ритуал»: путь-двойник на другой Характеристике, исходный путь — бросок с Преимуществом. [допущение] «правильная» — Характеристика пути проведения, и только если это I или W.",
    source: "Dark Seer / Ведун Тьмы",
    reader: "module/rules/dark-seer.mjs ← sheets/ritual-cast-dialog.mjs (darkSeerPaths), apps/ritual-cast.mjs castRitual (darkSeerAdvantage)"
  },
  "minion.ignoreInfamy.human": {
    label: "Игнорирует требования по Inf для Миньонов-людей (Змеиный Язык Отступника): в диалоге покупки Таланта «Миньон Хаоса» требование Бесчестия для группы «Человек» не проверяется.",
    source: "Serpent's Tongue / Змеиный Язык",
    reader: "module/rules/minion-build.mjs talentRequirements({ignoreInfamy}) ← apps/minion-talent.mjs"
  },
  "minion.ignoreInfamy.daemon": {
    label: "Игнорирует требования по Inf для Миньонов-демонов (Ведун Тьмы Демонолога): в диалоге покупки Таланта «Миньон Хаоса» требование Бесчестия для группы «Демон» не проверяется.",
    source: "Dark Seer / Ведун Тьмы",
    reader: "module/rules/minion-build.mjs talentRequirements({ignoreInfamy}) ← apps/minion-talent.mjs"
  },
  "trait.daemonicArmament": {
    label: "Призыв своего примитивного оружия: +X Dmg, +Y Pen, Reinforced, без Primitive, не тратит патроны; выронил (снял «Снаряжено») — растворилось. Вручную: поздний распад метательного/Piercing-снарядов, «естественное оружие» для Daemonic/Stuff of Nightmares.",
    source: "Daemonic Armament / Демоническое Вооружение",
    reader: "module/apps/daemonic-armament.mjs::toggleDaemonicArmament (кнопка kind:script, помощник apps/item-script.mjs); module/rules/daemonic-armament.mjs (daemonicArmamentWeaponData, isDaemonicArmament) ← rules/ammo-free.mjs, hooks.mjs (updateItem: растворение)"
  },
  "trait.daemonicPresence": {
    label: "Аура: враги в радиусе Y получают штраф −X к W (ступень Daemonic Dread 5/10/15/20 по X). Шаблон Черты несёт запись kind:aura; у существ бестиария — своя готовая запись.",
    source: "Daemonic Presence / Демоническое Присутствие (X/Y)", reader: "запись kind:aura в паке Черты → module/apps/mechanics.mjs syncAuraFlag (радиус по rating2, ступень — module/rules/daemonic-dread.mjs) → module/regions/auras.mjs sweepAurasOnScene; тест test/rules/daemonic-dread.test.mjs"
  },
  "trait.darkPrinceSChild": {
    label: "Покровитель Слаанеш ставится сам и не меняется (patronage.lockedSlaanesh); на 30/60/90 Inf — окно выбора: Многорукий +2 или +2 к максимуму Очков Бесчестия (infamy.darkPrinceMilestones, system.infamyMaxMod)",
    source: "Dark Prince's Child / Дитя Тёмного Принца",
    reader: "module/apps/naga-traits.mjs — grantLockedPatron/enforceLockedPatron/checkDarkPrinceMilestones (хуки warhammer-dbc.mjs)"
  },
  "trait.darkSight": {
    label: "Видит в темноте. Реализовано (wdbc-1rno.36): галочки «Слабый свет» и «Тьма» окна атаки у носителя стоят 0 с подписью «Ночное Зрение» (опознание — и по имени Черты). Автоопределения освещения сцены нет — галочки ставит стол.",
    source: "Dark Sight / Ночное Зрение", reader: "module/rules/vision-penalty-immunity.mjs — lightPenaltyImmunityReason; module/sheets/attack/mods.mjs"
  },
  "trait.dataAcquisition": {
    label: "Преимущество на все тесты Awareness механизировано (wdbc-u0by, kind:\"reroll\"/keepBest). Коды командования Лат — отдельная Черта Скитария My Own Master (trait.myOwnMaster), сверка Архетипов 28.09.2026",
    source: "Data Acquisition / Получение Данных",
    reader: "module/rules/item-rules.mjs (kind:\"reroll\" → rollMode-правило общего реестра)"
  },
  "trait.deadlyNaturalWeapons4": {
    label: "Когти 1d10+4 R, Pen 4, Reinforced (Тех-Ассасин).",
    source: "Deadly Natural Weapons (4, когти) / Смертельное Естественное Оружие", reader: "module/apps/mechanics.mjs (kind:\"integralAttack\" → buildIntegralAttackData, X из рейтинга — module/rules/integral-rating.mjs, wdbc-o368c)"
  },
  "trait.deadlyNaturalWeapons": {
    label: "Смертельное естественное оружие: 7 профилей с уроном и Pen X, Reinforced вместо Primitive — выбор галочками при получении.",
    source: "Deadly Natural Weapons / Смертельное Естественное Оружие", reader: "module/apps/mechanics.mjs (kind:\"integralAttack\" → buildIntegralAttackData, X из рейтинга — module/rules/integral-rating.mjs, wdbc-o368c); выбор — equipOptional"
  },
  "trait.dedicationToTheShrine": {
    label: "В начале сессии избирает один Путь Воина и одну Характеристику (кроме Inf/Cor): все успешные тесты на неё +1 Успех.",
    source: "Dedication to the Shrine / Приверженность Храму", reader: "ПРАВИЛО СТОЛА до задачи Sahara 32-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.dedication": {
    label: "Покровительство Бога и его божественный Трейт демонов.",
    source: "Dedication / Посвящение", reader: "packs-src Dedication: группа ИЛИ из четырёх kind:\"trait\" (божественные Трейты демонов) — выбор Бога окном при выдаче (apps/mechanics.mjs)"
  },
  "trait.digitigrade": {
    label: "+X к SPD; +5×X на группирование.",
    source: "Digitigrade / Двусоставный (X)", reader: "module/rules/digitigrade.mjs + запись kind:movement в паке Черты — module/combat/movement-actions.mjs"
  },
  "trait.divinelyGifted": {
    label: "Выбирает 1 дополнительную мутацию/субмутацию (кроме Доспеха Богов и Знания Веков). На покровительстве Бога может вместо этого выбрать 1 Дар. Реализовано без возможности: Возможность данными не выдаётся: выбор — ИЛИ-группа Конструктора Архетипа Нумен (kind:\"equipment\" по паку мутаций, equipChoiceIds без Доспехов Богов и Знаний Веков, submutationChoice; ветки Даров — с when.patronGod, лишние из выбора убирает module/apps/mechanics.mjs::orChoiceEntries).",
    source: "Divinely Gifted / Божественно Одарённый", reader: "РЕАЛИЗОВАНО (Sahara 32-dbc-114): механика — записи Конструктора на Черте в паке и их читатели; что сделано и что остаётся вручную — в notes Черты"
  },
  "trait.emergencyMaintenance": {
    label: "Очко Бесчестия + полное действие: починить повреждение оружия/брони/снаряжения, обычно требующее до 1 смены работы (разъеденный AP брони, заклинившее/сломанное оружие, перегруженный щит).",
    source: "Emergency Maintenance / Экстренное Обслуживание",
    reader: "kind:script на Черте (цена 1 Очко Бесчестия) → module/combat/emergency-maintenance.mjs + module/rules/emergency-maintenance.mjs. Принадлежность вещи Легиону не проверяется — у предметов нет такого признака"
  },
  "trait.enduring": {
    label: "Нужно только 4 часа сна в сутки — подсказка у Сна на вкладке ТЕЛО. Порог Усталости = рейтинг Unnatural T и лечение как у Космодесантника делают соседние записи той же Черты (kind:\"fatigue\" unt, healing.astartes). НЕ сделано: сон в часах система не считает (стадии Сна идут по суткам), поэтому «4 часа» — подсказка, а не расчёт.",
    source: "Enduring / Стойкий",
    reader: "module/sheets/sheet-helpers.mjs (body.life, fx Сна); порог — module/rules/fatigue-grace.mjs (fatigueThresholdChar \"unt\")"
  },
  "trait.experimentalSerum": {
    label: "Может создавать Яды и Наркотики с вектором Рана/Инъекция из любых других, повышая редкость итогового (по усмотрению ГМа).",
    source: "Experimental Serum / Экспериментальная Сыворотка", reader: "ПРАВИЛО СТОЛА до задачи Sahara 32-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.expirationDate": {
    label: "Срок жизни 15+1d5 лет: бросок кнопкой на вкладке ТЕЛО (результат на Черте), строка «возраст / предел / осталось» с учётом Генетического Угасания, подсказка про ослабленный Ювенант. НЕ сделано: Ювенантная медицина в системе не считается вовсе (только текст препарата), смерть по достижении предела — решение ГМа.",
    source: "Expiration Date / Срок Годности",
    reader: "module/combat/replicant.mjs (rollLifespan, replicantBodyContext) — templates/actor/parts/tab-effects.hbs, sheets/tabs/body.mjs"
  },
  "trait.fatedPath": {
    label: "Предначертанный Путь: избранный Элитный архетип — −1000 опыта, всегда базовая цена, не удорожает прочие; его требования «проверяет ГМ» считаются выполненными.",
    source: "Fated Path / Предначертанный Путь",
    reader: "module/rules/fated-path.mjs::fatedEliteName — цена в module/apps/elite-buy.mjs::eliteCostFor, выбор ☆ в module/sheets/elite-picker.mjs::openElitePicker"
  },
  "trait.fanatic": {
    label: "Может перехватить атаку по союзнику.",
    source: "Fanatic / Фанатик", reader: "module/combat/fanatic-redirect.mjs — module/combat/attack.mjs fanaticIntercepts, attack-card.mjs (кнопки перехвата)"
  },
  "trait.fastLearner": {
    label: "+X% к опыту за сессию (прибавка опыта на листе и награды сессии). НЕ реализовано: +X% к СТАРТОВОМУ опыту — Этап 4 Мастера создания (constants/start-levels.mjs::startLevelValues) процент не читает.",
    source: "Fast Learner / Ловит на Лету (X)",
    reader: "module/rules/character.mjs (system.fastLearnerBonus по имени Черты) → module/sheets/actor-sheet.mjs (promptStatAdd bonusPercent), module/rules/session-rewards.mjs"
  },
  "trait.firePoint": {
    label: "Переброс стрелковой атаки за Очко Бесчестия или Закрепление занимают Огневую Точку: пока Хавок не сдвинется (кроме Отскока), не заляжет и не будет сбит с ног, все стрелковые атаки перебрасываются без траты Очка (раз на атаку).",
    source: "Fire Point / Огневая Точка",
    reader: "module/rules/fire-point.mjs — hooks.mjs::_attachFateContextMenu (занять точку платным перебросом, пункт «Переброс — Огневая Точка»), combat/brace-weapon.mjs::declareBrace (Закрепление), combat/fire-point.mjs (сдвиг токена/Повален гасят, combat/recoil.mjs — Отскок не гасит). «Даже с покровительством Нургла» — меню Очков запрет Переброса Нурглу не проверяет вовсе, исключение выполняется само"
  },
  "trait.flyer": {
    label: "Полёт: в воздухе SPD = X вместо обычной скорости, без модификаторов Размера (core.json «Flyer (X) / Летун»). X формулой (Гарпия: A.b×2) — от текущих Бонусов. Надбавки «+SPD пешком» к полёту не прибавляются, штрафы Перевеса/Piercing — да.",
    source: "Flyer / Летун (X)",
    reader: "module/rules/flight-speed.mjs::flightSpeedOf (по имени Черты, не по флагу) → module/rules/character/movement.mjs (SPD при высоте ≠ «не летит»); гейт высот — combat/movement-actions.mjs::actorHasFlyer; рейтинг-формула — флаг ratingFormula (rules/trait-grant.mjs)"
  },
  "trait.fromBeyond": {
    label: "Иммунитет Страх/Подавление/Паника и ментальным психосилам.",
    source: "From Beyond / Не От Мира Сего", reader: "записи Конструктора в паке Черты: fear.immune (combat/fear.mjs), suppression.immune (combat/suppression.mjs), panic.immune (combat/condition-ticks.mjs), psychic.mindImmune (rules/mind-immunity.mjs + hooks.mjs). Силы Тзинча/Слаанеш — по подтипу «Влияющие на разум» (категория пока пустая, силы внесут при ревью)"
  },
  "trait.fullyArmed": {
    label: "Не-тяжёлое стрелковое оружие с модом Custom Grip считается удобным: +1 надёжность и ½ веса (окр.▼) такого оружия в расчёте Разгрузки. Смоделировано (wdbc-1rno): module/combat/fully-armed.mjs (детект Черты+мода по имени «Персональный Хват»), подключено в module/combat/weapon-mods.mjs::getModEffects (Надёжность) и module/constants/rig.mjs (вес). Прежняя пометка «мод Custom Grip не заведён нигде в системе» была ошибочной — мод существовал под русским переводом «Персональный Хват» (packs-src/weapon-mods/Стрелковое/Прочие/Personal_Grip и .../Рукопашное/Разное/Personal_Grip__Melee), найден по книжному тексту, а не по литеральной строке «Custom Grip». Перезарядка (62-0252 Q3, 24.10.2026): −1 ОД «вплоть до ½» (не ниже 1 ОД) для любого оружия с Custom Grip — combat/fully-armed.mjs::fullyArmedReloadApCost, подключено в combat/reload.mjs; с Rapid Reload скидки не складываются, берётся лучшая.",
    source: "Fully Armed / Во Всеоружии", reader: "module/combat/fully-armed.mjs"
  },
  "trait.geneticDecay": {
    label: "+1 к каждому урону в Характеристики за мутацию (не Дар Богов — у Дара заполнен бог) и −1 год предела возраста за мутацию. Единая арифметика надбавок — module/rules/char-damage-bonus.mjs (applyCharDamage, Прижигание через него, Импровизированная Руна Сигиллита).",
    source: "Genetic Decay / Генетическое Угасание",
    reader: "module/combat/char-damage.mjs (applyCharDamage), module/combat/replicant.mjs (replicantBodyContext); арифметика — module/rules/replicant.mjs"
  },
  "trait.geneSplice": {
    label: "По одной адаптации из Сенсорных, Защитных и Атакующих + до 3 дополнительных (в т.ч. Продвинутые), каждая −5% «Ловит на Лету». Возможностью не выражается и в ней не нуждается: выбор — МЕХАНИКА расы Сплайс (группа «Ген-Сплайс», equipChoiceIds + equipBudgetMin), счёт — module/rules/splice-adaptations.mjs по меткам flags.warhammer-dbc.spliceAdaptation Черт-адаптаций → rules/character.mjs (fastLearnerBonus).",
    source: "Gene-Splice / Ген-Сплайс", reader: "РЕАЛИЗОВАНО (Sahara 32-dbc-114): механика — записи Конструктора на Черте в паке и их читатели; что сделано и что остаётся вручную — в notes Черты"
  },
  "trait.hardAsStone": {
    label: "Крепкий как Камень: Преимущество на тест против яда (сопротивление Toxic), на тест заражения болезнью (кнопка «Заражение» на болезни) и на тест вакуума (начало Хода в вакууме) — бросок дважды, берётся лучший; без сна до 3 суток без штрафа (лестница Сна), подсказка длительности сна 3 ч +3 ч за бессонные сутки (до 9). Лечение и мутации — отдельные возможности healing.astartes и mutations.asAstartes той же Черты. Защита от радиации −3 учитывается в радиации сцены: module/rules/radiation-scene.mjs::radProtectionOf (строка «Крепкий как Камень −3», вычитается из уровня фона).",
    source: "Hard as Stone / Крепкий как Камень",
    reader: "module/rules/squat-traits.mjs poisonResistReroll() — module/hooks.mjs (_applyWeaponPropEffect); diseaseResistReroll() — module/combat/disease-infection.mjs; vacuumResistReroll() — module/combat/vacuum.mjs; module/rules/squat-traits.mjs sleepGraceDays() — module/rules/character.mjs (vitalCtx) и module/sheets/sheet-helpers.mjs (life)"
  },
  "resist.poisonAdvantage": {
    label: "Преимущество на тест против яда (сопротивление Toxic): бросок дважды, берётся лучший. Адаптация Сплайса «Живучесть». Преимущество против болезней — отдельная возможность resist.diseaseAdvantage той же Адаптации; Усталость и Оглушение — текстом.",
    source: "Adaptation: Resilience / Адаптация: Живучесть",
    reader: "module/rules/squat-traits.mjs poisonResistReroll() — module/hooks.mjs (_applyWeaponPropEffect, сопротивление Toxic)"
  },
  "resist.diseaseAdvantage": {
    label: "Преимущество на тест заражения болезнью (кнопка «Заражение» на болезни): бросок дважды, берётся лучший. Адаптация Сплайса «Живучесть». Усталость и Оглушение — текстом.",
    source: "Adaptation: Resilience / Адаптация: Живучесть",
    reader: "module/rules/squat-traits.mjs diseaseResistReroll() — module/combat/disease-infection.mjs (rollInfectionTest)"
  },
  "mutations.asAstartes": {
    label: "Получает мутации как Космодесантник, а не человек: пороги Мутации 10/30/60/90 вместо 10/20/40/60/80 (поблажка лоялистам-Астартес сюда не входит — она про их геносемя)",
    source: "Hard as Stone / Крепкий как Камень (Скват); Stepchildren of the Gods / Пасынки Богов (Зверолюд)",
    reader: "module/rules/character.mjs nextMutationThreshold()"
  },
  "trait.hollowBones": {
    label: "T.b вдвое (окр.▲) при Поглощении I(Cr) урона.",
    source: "Hollow Bones / Пустые Кости",
    reader: "module/rules/hollow-bones.mjs::hollowBonesTb → module/combat/damage.mjs applyDamageToActor (подвид crushing), пометка в карточке урона. Падение (обычный I без Cr) не затрагивает — решение владельца 01.10.2026"
  },
  "trait.hoverer": {
    label: "Парение со скоростью SPD X (по имени Черты Flyer/Hoverer; без Flyer — только Приземная высота).",
    source: "Hoverer / Парящий (X)", reader: "module/rules/flight-speed.mjs flightSpeedOf() → module/rules/character/movement.mjs; гейт высот — module/combat/movement-actions.mjs actorHasFlyer()"
  },
  "trait.hypnoScars": {
    label: "Критический Провал теста на Интеллекте (Характеристика или Навык на ней) — Ступор на 1 Раунд сам; Предел Крит. Провала таких тестов 86+ (правило replicant.hypnoScars.critRange). НЕ сделано: тесты I, которые идут не через общий расчёт исхода (свои окна Техночудес, Крафта и т.п.), Ступор не накладывают.",
    source: "Hypno-Scars / Гипно-Шрамы",
    reader: "module/rules/kind-outcome.mjs (resolveKindOutcome) → module/combat/replicant.mjs (applyHypnoScarsStun); Предел — module/rules/library/replicant.mjs"
  },
  "trait.imperialSanctioning": {
    label: "Связанный (ставит Архетип). Потратив Очко Бесчестия на переброс Феномена («Усмирение Варпа»), вызвавшего Прорыв, перебрасывает и Прорыв без траты Очка.",
    source: "Imperial Sanctioning / Имперское Санкционирование",
    reader: "module/rules/calm-warp.mjs::hasImperialSanctioning — кнопка бесплатного переброса Прорыва на карточке оплаченного переброса Феномена (module/combat/calm-warp.mjs::handleCalmWarpClick; кнопки «Усмирение Варпа» — module/sheets/tabs/psychic.mjs). «Связанный» — system.psykerClass Архетипа (module/apps/archetypes.mjs::applyArchetype)."
  },
  "trait.incorporeal": {
    label: "Нематериален; проходит сквозь стены; +30 Stealth.",
    source: "Incorporeal / Бесплотный", reader: "запись Конструктора в паке Черты: capability plane.incorporeal → module/rules/incorporeal.mjs (isIncorporealNow); правило library/core.mjs plane.incorporealStealth (+30 Скрытность, предикат incorporeal), запрет атак между планами — module/sheets/attack/dialog.mjs (planeAttackBlockReason). Не смоделировано: Flyer (6) и «сквозь препятствия» — проверки стен в системе нет"
  },
  "trait.inspiringPresence": {
    label: "Союзник (та же диспозиция токена) в поле зрения Чемпиона тратит его Очко Бесчестья на переброс или на +10 — строки «Переброс за Очко Бесчестия: <Чемпион>» и «Добавить +10 за Очко Бесчестия: <Чемпион>» в меню карточки теста (правый клик); чужим клиентом Очко списывает ГМ. Переброс уже переброшенного теста система не запирает. Согласие Чемпиона не спрашивается — решает стол; «видимость» — дальность и сектор обзора токена без стен.",
    source: "Inspiring Presence / Вдохновляющее Присутствие",
    reader: "module/rules/inspiring-presence.mjs, module/combat/inspiring-presence.mjs (inspiringChampionsFor/spendInspiringInfamy/applyInspiringSpendRelay), module/hooks.mjs::_attachFateContextMenu, warhammer-dbc.mjs (сокет inspiringPresenceSpend)"
  },
  "trait.itWonTHurt": {
    label: "Первая Помощь без анестезии: цель получает 1d5 Усталости, но восстанавливает столько же Ран; Алхимик получает 1 Очко Боли.",
    source: "It Won't Hurt… / Будет Не Больно…", reader: "ПРАВИЛО СТОЛА до задачи Sahara 32-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.justCivilian": {
    label: "Знает 2 Пути на выбор (можно начать следовать в любой момент). +1 Очко Судьбы к максимуму; избирает Элитный Архетип, сохраняющий цену;",
    source: "Just Civilian / Просто Гражданский + Взор Судьбы", reader: "ПРАВИЛО СТОЛА до задачи Sahara 32-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.legionnaireVirtuoso": {
    label: "Стрелковое оружие со свойством Legion (Легион): +1 кубик урона, наименьший отбрасывается — на любом профиле этого оружия (приклад, штык). Складывается с Рвущим: болтер Легиона 1d10 → 3d10, два наименьших отбрасываются.",
    source: "Legionnaire Virtuoso / Легионер-Виртуоз",
    reader: "module/rules/legionnaire-virtuoso.mjs (isLegionRangedWeapon), module/combat/attack.mjs (wp.extraDropLowest), module/combat/weapon-properties.mjs::applyDamageDiceMods"
  },
  "trait.legionSurgery": {
    label: "Проваленный тест лечения/работы с геносеменем — за Очко Бесчестия пройден с 1 Успехом; после Первой Помощи, поднявшей Раны десантника в Замедленной Анимации до −7 и выше, — за Очко Бесчестия пробудить его.",
    source: "Legion Surgery / Хирургия Легиона",
    reader: "module/rules/legion-surgery.mjs — sheets/tabs/healing.mjs (каждый тест Medicae окна Лечения, пробуждение после Первой Помощи; метка Анимации — sheets/tabs/death.mjs::doSusAnimation), hooks.mjs::_attachFateContextMenu (провал Medicae / For.Lore (Astartes Implants) с листа, флаг карточки skillTest из sheets/actor-sheet.mjs::_runTest). Иных тестов «работы с геносеменем» в системе нет"
  },
  "trait.limitedLift": {
    label: "Летит только с грузом не тяжелее Ношения; S от брони не поднимает Ношение для полёта, броня не гасит свой вес. Уже летящую Гарпию с перегрузом система сама не приземляет — только не даёт взлететь/сменить высоту.",
    source: "Limited Lift / Ограниченная Подъёмная Сила",
    reader: "module/rules/limited-lift.mjs → module/rules/character.mjs (system.encumbrance.flight) → module/combat/movement-actions.mjs::showFlightDialog (запрет взлёта)"
  },
  "trait.lordOfTheStreams": {
    label: "Тест W−30: проводит суда Эльдар сквозь потоки Варпа (быстрее имперских прыжков, но на короткие дистанции/множество коротких).",
    source: "Lord of the Streams / Владыка Потоков", reader: "ПРАВИЛО СТОЛА до задачи Sahara 32-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.lyingSpeechOfALiar": {
    label: "Преимущество на соц. тесты механизировано (wdbc-u0by, kind:\"reroll\") — опциональная радиокнопка на ЛЮБОМ соц. тесте, честное самоподтверждение (resolveTest вообще не знает ПРОТИВ КОГО идёт соц. тест — персистентный флаг на цели физически не смог бы это гейтить, проверено). Обращение бросков Deceive и +1 успех при провале встречного Deceive/Scrutiny против него — не механизировано",
    source: "Lying Speech Of A Liar / Лживые Речи Лжеца",
    reader: "module/rules/item-rules.mjs (kind:\"reroll\" → опциональный переброс в диалоге теста)"
  },
  "trait.maneuverable": {
    label: "+20 всаднику на тесты поворотов и Заноса (только скакуны/байки, как в книге).",
    source: "Maneuverable / Манёвренный", reader: "module/rules/mount.mjs maneuverMods() (:330), turnOptions/skidInfo; UI — module/sheets/tabs/mount-panel.mjs"
  },
  "trait.masterOfMachines": {
    label: "Игнорирует требования по Inf для Миньонов-машин. Черта выдаёт общую возможность minion.ignoreInfamy.machine — этот ключ ею не используется (сверка Архетипов 28.09.2026).",
    source: "Master of Machines / Повелитель Машин", reader: "РЕАЛИЗОВАНО (Sahara 32-dbc-114): механика — записи Конструктора на Черте в паке и их читатели; что сделано и что остаётся вручную — в notes Черты"
  },
  "trait.myOwnMaster": {
    label: "Коды командования для Боевых Лат Скитария не работают.",
    source: "My Own Master / Сам Себе Хозяин", reader: "module/rules/binary-dominion.mjs::hasMyOwnMaster — Скитарий с Чертой не цель Бинарного Владычества (isBinaryCommandTarget: нет подмены Command → Tech-Use, binaryDominionRisk не поднимает Риск до 3). «Обязан выполнять команды Механикус» Лат — повествование, ведёт ГМ (Sahara 530-my-own-master, 21.11.2026)"
  },
  "trait.masterOfMindsOfMonKeigh": {
    label: "Если Люди под его командованием не знают его природы (или признают лидером) — за Очко Судьбы даёт им Fearless (с инстинктом самосохранения)…",
    source: "Master of Minds of Mon-Keigh / Повелитель Разумов Мон-Кей", reader: "ПРАВИЛО СТОЛА до задачи Sahara 32-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.mockeryOfLife": {
    label: "Раз в Раунд, когда Раны опускаются ниже 0, демон может пройти тест Т+10 и при Успехе остаться с 0 Ран.",
    source: "Mockery of Life / Насмешка Над Жизнью", reader: "записи Конструктора в паке Черты: wounds.mockeryOfLife (combat/demon-god-traits.mjs) и poison.immune. Не смоделировано: исключение Варп-Нестабильности — урона от неё система не наносит"
  },
  "trait.monodevotant": {
    label: "Переброс неудачных тестов Лояльности; без субстанции 1d10+W.b дней — штраф −10 ко всем Характеристикам (−5 за каждый доп. день);",
    source: "Monodevotant / Монозависимый", reader: "ЧАСТИЧНО: module/rules/minion-loyalty.mjs::hasMonodevotant → module/combat/minion-loyalty-test.mjs::rollLoyaltyTest (провал теста Лояльности перебрасывается сам); ломка — rules/monodevotant.mjs::monodevotantRules (штраф по Календарю), кнопка дозы combat/monodevotant.mjs::giveMonodevotantSubstance; «покинуть хозяина или умереть» — карточка-развилка ГМу при каждом росте ломки (combat/monodevotant.mjs::processMonodevotantWithdrawal, hooks.mjs updateWorldTime, кнопки .wh-monodevotant-btn; Sahara 582)"
  },
  "trait.multipleArms": {
    label: "Рейтинг = общее число рук (бюджет рук) и +1 Атака за Ход на каждую пару рук сверх первой (нечётная лишняя рука — пара), но не больше 2+P.b рук за Ход (handsUsablePerTurn). Не автоматизировано: независимые пары (выстрел + рукопашная в один Ход), счёт по парам для Талантов «Два оружия».",
    source: "Multiple Arms / Многорукий (X)", reader: "module/rules/hands.mjs baseHandsFromTraits()/maxHands() (бюджет рук) + multipleArmsAttackBonus()/handsUsablePerTurn() → module/combat/attack-limit.mjs attackActionLimit(); тесты test/combat/attack-limit.test.mjs"
  },
  "trait.mutant": {
    label: "Имеет X мутаций.",
    source: "Mutant / Мутант", reader: "module/rules/minion-build.mjs::minionCorruption (Порча Миньона не ниже X×20) и minionMutationCount (X бросков по таблице мутаций) — apps/minion-creator.mjs::createMinionActor"
  },
  "trait.naturalWeapons": {
    label: "Естественное оружие: профили Кулаки/Когти/Косы/Щупальца/Рога/Укус/Копыта с X рейтинга — выбор галочками при получении.",
    source: "Natural Weapons / Естественное Оружие", reader: "module/apps/mechanics.mjs (kind:\"integralAttack\" → buildIntegralAttackData, X из рейтинга — module/rules/integral-rating.mjs, wdbc-o368c); выбор — equipOptional"
  },
  "trait.newMen": {
    label: "Лечится как космодесантник; иммунитет к болезням; яды/наркотики/медикаменты вдвое короче и без побочных эффектов; d20 на Кровотечении и затягивание T+0; до 3 суток без сна; операции легче; переломы заживают вчетверо быстрее. Текстом: пищевые отравления, совместимость крови/органов, отращивание утраченных частей тела (у потери конечности нет таймера отрастания).",
    source: "New Men / Новые Люди",
    reader: "возможности на Черте — healing.astartes, immunity.disease, newMen.drugs, newMen.bleeding, newMen.sleep, newMen.surgery, newMen.regeneration (module/rules/new-men.mjs)"
  },
  // ── New Men / Новые Люди (Йигори, сверка главы I, 28.09.2026) ─────────────
  "immunity.disease": {
    label: "Иммунитет ко всем болезням, даже сверхъестественным: болезнь на лист не ложится",
    source: "New Men / Новые Люди",
    reader: "module/rules/new-men.mjs diseaseCreateBlocked() — warhammer-dbc.mjs Hooks.on(\"preCreateItem\")"
  },
  "newMen.drugs": {
    label: "Яды, наркотики, медикаменты: срок вдвое (окр.▼), пост-эффект не наступает, разовый эффект медикамента вдвое",
    source: "New Men / Новые Люди",
    reader: "module/rules/new-men.mjs — sheets/tabs/drugs.mjs applyDrug/triggerAfterEffect"
  },
  "newMen.bleeding": {
    label: "Кровотечение: d20 вместо d10; в начале своего Хода — тест T+0, успех затягивает Кровотечение",
    source: "New Men / Новые Люди",
    reader: "module/rules/new-men.mjs — combat/condition-ticks.mjs processConditionTurnStart/processConditionTurnEnd"
  },
  "newMen.sleep": {
    label: "Сон: до 3 суток без сна без штрафа (первая стадия Сна — на третьи бессонные сутки)",
    source: "New Men / Новые Люди",
    reader: "module/rules/squat-traits.mjs sleepGraceDays() (общее с Крепким как Камень) — rules/character.mjs и sheets/sheet-helpers.mjs (ctx.sleepGraceDays, constants/vitals.mjs)"
  },
  "newMen.surgery": {
    label: "Пришивание и установка бионики: штраф Medicae вдвое (−15 вместо −30), восстановление/адаптация вдвое",
    source: "New Men / Новые Люди",
    reader: "module/rules/new-men.mjs — sheets/tabs/healing.mjs applyReattach/resolveBionicTest"
  },
  "newMen.regeneration": {
    label: "Перелом (бесполезная конечность): срок в лубке вчетверо короче; потерянные глаз (7 суток), рука/кисть/нога/стопа (2 месяца) отрастают сами. Органы без стороны (язык, почка, лёгкое) и пальцы в системе не хранятся — текстом.",
    source: "New Men / Новые Люди",
    reader: "module/rules/new-men.mjs splintDays() — sheets/tabs/healing.mjs applySetLimb; module/combat/limb-regen.mjs (таймер в preUpdateActor, возврат — часы Состояний), сроки — rules/limb-loss.mjs LIMB_REGEN_DAYS"
  },
  "trait.nimble10": {
    label: "Штраф атакующим по нему (−X, Рейтинг Черты).",
    source: "Nimble (10) / Проворный", reader: "module/rules/resolve-test.mjs traitRatingSum() — считает по имени Черты, суммируя Рейтинги"
  },
  "trait.nimble": {
    label: "Штраф атакующим по нему (−X, Рейтинг Черты).",
    source: "Nimble / Проворный", reader: "module/rules/resolve-test.mjs traitRatingSum() + module/rules/library/core.mjs + module/rules/character/armour.mjs (по имени Черты)"
  },
  "trait.nobleEugenics": {
    label: "Выбирает 2 Характеристики — они становятся дружественными в плане продвижений и остаются такими, независимо от Покровительства. Реализовано диалогом выбора при выдаче Архетипа (записи aptOverride), этот ключ не используется.",
    source: "Noble Eugenics / Благородная Евгеника",
    // Реализация — не через этот ключ: module/apps/subrace-choice.mjs
    // (ARCHETYPE_APTITUDE_CHOICES) → apps/archetypes.mjs::applyArchetype →
    // rules/aptitude-overrides.mjs. Ключ никем не выдаётся — reader пуст.
    reader: "ПРАВИЛО СТОЛА до задачи Sahara 32-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.ogryn": {
    label: "+15 S и T, −15 Ag и Int, +15 Ран, набор Трейтов и Талантов огрина — работает и у Миньона: данные самого предмета Огрин (charValueBonuses + каскад Трейтов/Талантов в Механике).",
    source: "Ogryn / Огрин", reader: "пак-предмет Огрин (flags.mechanics + system.effects) + module/rules/library/ogryn.mjs OGRYN_TRAIT_RULES (по Трейтам Brute Physiology/BONE-Head); тест test/rules/library/ogryn-traits.test.mjs"
  },
  "trait.packConsciousness": {
    label: "Стая (Отряд, где у всех бойцов эта Черта): бонусы Команд вдвое, все три эффекта Командного Присутствия даже без Командира (W — наибольшая в стае), Реакция члена стаи в 3 м на Уклонение. Текстом: невербальный язык стаи.",
    source: "Pack Consciousness / Сознание Стаи",
    reader: "возможность command.packConsciousness на Черте"
  },
  "command.packConsciousness": {
    label: "Стая Йигори: бонусы Команд вдвое, все три эффекта Присутствия без Командира (W — наибольшая в стае), Реакция члена стаи в 3 м на Уклонение",
    source: "Pack Consciousness / Сознание Стаи",
    reader: "module/combat/command-state.mjs commandNodesFor (node.pack) → rules/command-effects.mjs commandRulesFor/commandEffectNode; borrowCoverReaction (Уклонение, combat/defense.mjs)"
  },
  "trait.performance": {
    label: "Раз в раунд — Реакция + Очко Судьбы: +A.b к поглощению урона до начала следующего хода. Талант (Скл. A/Fin; требование — Арлекин).",
    source: "Performance / Выступление (талант)", reader: "запись Конструктора в паке Черты: capability fate.performance + кнопка → module/combat/fate-abilities.mjs usePerformance (Реакция + Очко Судьбы, временный ActiveEffect +A.b к AP зон до начала следующего Хода)"
  },
  "trait.phase": {
    label: "Переключает Incorporeal (полудействие).",
    source: "Phase / Фаза", reader: "запись Конструктора в паке Черты: capability plane.phase + кнопка kind:script → module/apps/phase-shift.mjs togglePhase (полудействие, флаг planeToggled; состояние — module/rules/incorporeal.mjs)"
  },
  "trait.pheromoneGlands": {
    label: "+10 к социальным тестам против дышащих феромонами людей; Соблазнение противоположного пола +30, того же — 0. Дышит ли собеседник и его пол решает стол — галочки в окне броска.",
    source: "Pheromone Glands / Феромонные Железы",
    reader: "записи kind:\"testMod\" на Черте (область social +10; Charm +20) — module/rules/item-rules.mjs"
  },
  "trait.preferredStrike": {
    label: "Доп. куб урона для переброса за каждый −10 от Сочленений цели (макс 3). Талант-снижение штрафа не уменьшает кубы. До ½ P.b раз/битву.",
    source: "Preferred Strike / Предпочтительный Удар", reader: "ПРАВИЛО СТОЛА до задачи Sahara 32-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.psyber": {
    label: "Связь хозяин↔псайбер: кнопка «Связать с хозяином» назначает псайбера носителем манифестации хозяина (Путь «Псайбер-Фамильяр»). Чувства, телепатия, направление и расстояние — текстом.",
    source: "Psyber / Псайбер (X)", reader: "запись kind:script на Черте → module/apps/psyber-link.mjs linkPsyberToMaster() → module/rules/psychic-vessel.mjs setPsychicVessel; заметка — module/sheets/tabs/psychic.mjs; тест test/apps/psyber-link.test.mjs"
  },
  "trait.psyker": {
    label: "Является псайкером. Миньон с этой Чертой считается псайкером (system.isPsyker, PR ≥ 1) — у персонажей и рас флаг ведёт чарген.",
    source: "Psyker / Псайкер", reader: "module/rules/psyker.mjs minionHasPsykerTrait() → module/rules/character/final-pools.mjs prepareFinalPools (только Миньоны)"
  },
  "trait.quadruped": {
    label: "SPD и вес Ношения ×2 (весь SPD вместе с надбавками; Подъём и Толкание не меняются). Рейтинги 0 и 2 — всегда; рейтинг 1 — на четвереньках (×2) или прямоходящий (как без Трейта), кнопка режима на Черте. Руки по рейтингу — текстом.",
    source: "Quadruped / Четвероногий (X)", reader: "module/rules/quadruped.mjs quadrupedMultiplier() → module/rules/character/movement.mjs (SPD) и module/rules/character.mjs (Ношение); режим — module/apps/quadruped-mode.mjs; тест test/rules/quadruped.test.mjs"
  },
  "trait.quietElimination": {
    label: "РЕАЛИЗОВАНО (wdbc-1rno.3): два независимых пункта. (1) «Атакует Врасплох» — attack.mjs::targetSurprised (per-attack галочка «Цель Врасплох», любое оружие) → +1 куб урона (attack-outcome.mjs::bonusDamageDice) + строка в карточке «цель не издаёт звука» (честно без детектора смерти). (2) «Только ножи/игольчатые/осколочные пистолеты» — +10 к атаке независимо от Врасплох, situational-мод sheets/attack/mods.mjs (isQuietEliminationWeapon). Игольчатое оружие без единого структурного признака в данных (разные фракции — разный weaponType) — распознаётся по имени предмета, честная граница.",
    source: "Quiet Elimination / Тихое Устранение",
    reader: "module/rules/quiet-elimination.mjs (hasQuietElimination, isQuietEliminationWeapon), module/sheets/attack/mods.mjs (+10 auto-мод), module/sheets/attack/form.mjs+dialog.mjs (targetSurprised), module/combat/attack.mjs (+1 куб, note), module/combat/attack-outcome.mjs::bonusDamageDice"
  },
  "trait.razorTalons": {
    label: "Когти на ногах (не руках): Razor Sharp.",
    source: "Razor Talons / Бритвенные Когти",
    reader: "запись Механики kind:\"attackProp\" (apScope name:Когти на Ногах) на самой Черте → module/rules/item-rules.mjs → grantWeaponProp в диалоге атаки; оружие «Когти на Ногах» — выбор Deadly Natural Weapons"
  },
  "trait.regeneration": {
    label: "В начале Хода тест T+0 → +X Ран.",
    source: "Regeneration / Регенерация (X)",
    reader: "module/combat/rubric-sorcerer.mjs::regenerationTurnStart, ::rollRegeneration (карточка в начале Хода раненого: тест T+0 или пропуск действий; органы и бионика — вручную) — Sahara 1-54b9"
  },
  "trait.reliableSoldier": {
    label: "Выбирает по одному типу рукопашного и стрелкового оружия: +2 Dmg, +1 Pen, +1 надёжность.",
    source: "Reliable Soldier / Надёжный Вояка", reader: "запись Конструктора в паке Черты: capability weapon.reliableSoldier + кнопка выбора типов → module/apps/reliable-soldier.mjs, бонус — module/combat/attack.mjs (reliable), правило module/rules/reliable-soldier.mjs. Не смоделировано: +1 надёжность"
  },
  "trait.ritualOfEightSpokes": {
    label: "Каждую неделю получает видение с требованием определённого жертвоприношения («отец 5 детей», «предавший лучшего друга» и т.п.).",
    source: "Ritual of Eight Spokes / Ритуал Восьми Спиц", reader: "module/combat/cognitae.mjs eightSpokesVision / eightSpokesSacrifice; rules/cognitae-talents.mjs eightSpokesPenalty — штраф в тестах кнопок Когнитэ"
  },
  "trait.runt": {
    label: "−4 к максимуму Ран; винтовки — как длинные; двуручное стрелковое — только двумя руками; Compact снимает штрафы.",
    source: "Runt / Коротышка",
    reader: "module/rules/runt.mjs isRunt() — максимум Ран: module/rules/character.mjs (effectiveMax); винтовка как длинная: module/combat/weapon-mods.mjs getModEffects(); без «1р»: module/rules/hands.mjs availableRangedGrips() и module/sheets/attack-dialog.mjs. Оружие Размера 0 — ограничений нет, ничего не нужно"
  },
  "trait.scrounge": {
    label: "Смена работы + Очко Бесчестия: 2d10 расходников (магазины, гранаты и бомбы, химия) до R2.",
    source: "Scrounge / Наскрести",
    reader: "kind:script на Черте (цена 1 Очко Бесчестия) → module/apps/scrounge.mjs (бросок 2d10, Обозреватель компендиумов до R2) + module/rules/scrounge.mjs. «Клады на черный день» — решение ГМа"
  },
  "trait.serpentSTongue": {
    label: "При провале теста социального взаимодействия, командования или допроса может потратить Очко Бесчестия, чтобы вместо этого преуспеть на 1 Успех — кнопка в карточке проваленного теста социального Навыка или голой F. «+1 Успех к Усилению на социальные взаимодействия» — напоминание в карточке траты на Усиление (Усиление тратится до броска и с тестом не связано, прибавить Успех автоматически не к чему).",
    source: "Serpent's Tongue / Змеиный Язык",
    reader: "module/rules/infamy-fail-success.mjs ← apps/infamy-fail-success.mjs (кнопка sheets/actor-sheet.mjs _runTest, обработчик module/hooks.mjs), apps/infamy-points.mjs spendInfamy (boost)"
  },
  "trait.serumHook": {
    label: "Сыворотка раз в неделю по Календарю: строка и кнопка «принять» на вкладке ТЕЛО, приём предмета «Сыворотка Репликанта». Неделя вышла — 1d5 урона в S и 1d5 в T каждые 8 ч игрового времени, восстановление S/T отдыхом заблокировано до приёма. НЕ сделано: Исследование и Крафт сыворотки незнакомым химиком — текстом.",
    source: "Serum Hook / Крючок Сывороток",
    reader: "module/combat/replicant.mjs (serumHookClock в combat/condition-clock.mjs, takeSerum), module/rules/replicant.mjs (serumHookRules — источник serumHook в rules/sources.mjs), sheets/tabs/drugs.mjs (applyDrug)"
  },
  "trait.servoskull": {
    label: "Size (−2), Hoverer, Machine; одна «рука» со встроенным оружием и +15 на тесты с ним.",
    source: "Servoskull / Сервочереп", reader: "РЕАЛИЗОВАНО (Sahara 32-dbc-114): механика — записи Конструктора на Черте в паке и их читатели; что сделано и что остаётся вручную — в notes Черты"
  },
  "trait.singleCombat": {
    label: "Бой один на один (на сцене ровно один враг в контакте, и у него в контакте никого, кроме Палача): +1 Успех к успешной рукопашной атаке, Уклонению, Парированию и тестам WS/S/A (и Навыков на них) с листа; во встречном тесте WS/A с листа Сверхъестественная Характеристика противника не сводит его проигрыш к ничьей. НЕ сделано: прочие пути бросков WS/S/A (Захват, приёмы-состязания со своим броском) — там +1 Успех не прибавляется; без токена на сцене бой один на один не распознаётся.",
    source: "Single Combat / Бой Один На Один",
    reader: "module/rules/single-combat.mjs, module/combat/single-combat.mjs, module/rules/kind-outcome.mjs, module/rules/test-kind.mjs::resolveOpposed (noUnnaturalTie), module/combat/attack.mjs (singleCombatDeg), module/combat/defense.mjs (Уклонение/Парирование), module/sheets/actor-sheet.mjs (встречный с соперником-игроком)"
  },
  "trait.skyPredator": {
    label: "Атака с Базой «Натиск», пока персонаж в воздухе (Высота не «приземлён»): карточка урона даёт кнопку «Кубик→Успехи» на два кубика попадания вместо одного. НЕ заперто: «до 2 кубиков за Ход» между разными попаданиями/атаками — считает стол.",
    source: "Sky Predator / Хищник Небес",
    reader: "module/rules/die-swap.mjs (SKY_PREDATOR, swapDiceFor), module/combat/attack.mjs (skyPredatorOn), module/combat/attack-card.mjs (кнопки .wh-dmg-swap-btn)"
  },
  "trait.sonarSense": {
    label: "Сонар (круговой обзор) на 30 м.",
    source: "Sonar Sense / Сонарное Чувство",
    reader: "module/rules/item-rules.mjs (CAPABILITY_OVERRIDES — вытесняет conditions.blinded, rules/library/conditions.mjs), module/rules/blindness.mjs (hasAlternativeSenses/suffersBlindness — окно атаки, Трудный Ландшафт, «атаки по Ослеплённому Незримые» в combat/attack.mjs). «все штрафы Ослепления игнорируются» (wdbc-x1nz.2.89); круговое восприятие 30 м сквозь стены и тьму — module/rules/perception.mjs::perceives (свидетели Атраментара, Живой Стяг). Запертая комната — решает ГМ"
  },
  "trait.sophisticatedCombat": {
    label: "+1 успех на WS/A при числ. превосходстве врага; переброс WS/A в бою 1-на-1. Если WS противника ниже — Unnatural WS (+1).",
    source: "Sophisticated Combat / Утончённый Бой", reader: "записи Конструктора на Черте (переброс); +1 Успех против превосходства — module/combat/single-combat.mjs::sophisticatedBonus"
  },
  "trait.sophisticatedSpeech": {
    label: "+15 на соц. тесты при знании фракции собеседника (+10). Может потратить 1 Очко Боли, чтобы преуспеть в провальном соц.",
    source: "Sophisticated Speech / Утончённая Речь", reader: "запись Конструктора в паке Черты: kind:testMod (область social, +15, галочка в окне социального теста). Не смоделировано: «+10», Очко Боли ради успеха против друкхари"
  },
  "trait.sorcerer": {
    label: "+d10 стартовой Порчи; в расчёте психической силы — Связанный.",
    source: "Sorcerer / Чародей",
    reader: "Черта несёт psyker.alwaysBound (rules/character/final-pools.mjs); +1d10 Порчи — запись kind:corruption на Архетипе Чародей (apps/mechanics.mjs, бросок при выдаче)"
  },
  "trait.sorcerousBarrier": {
    label: "Не перегружающийся колдовской щит-купол 1-35. Включается и выключается за свободное действие.",
    source: "Sorcerous Barrier / Чародейский Барьер", reader: "запись «Снаряжение» в паке Черты выдаёт щит «Чародейский Барьер» (packs-src/shields/Чародейский: купол, чародейский, 1-35, overloadThreshold 0) — общий путь щитов module/combat/damage.mjs::_rollActiveShield; включение/выключение — статус щита на листе"
  },
  "trait.soulBound": {
    label: "Защита души ценой жертвы.",
    source: "Soul-Bound / Душесвязанный", reader: "запись Конструктора в паке Черты: capability psychic.perilTwoRolls → module/combat/rubric-sorcerer.mjs rollPeril (два броска, берётся мягкий). Не смоделировано: плата Патрону (зрение/Характеристика/мутация), долг"
  },
  "trait.stampede": {
    label: "Паническая скачка при провале теста Воли — ТОЛЬКО подсказка Мастеру в карточке проваленного теста Страха; сдвиг токена на Натиск, Напролом по всем на пути и цепная реакция соседей с Трейтом не автоматизированы (тесты Воли бросаются в десятках мест).",
    source: "Stampede / Затопот", reader: "module/rules/stampede.mjs stampedeNoteHtml() → module/combat/fear.mjs _executeFearRoll (карточка провала Страха); тест test/combat/stampede-note.test.mjs"
  },
  "trait.stand": {
    label: "Всадник стоит: руки свободны, попадания делятся по чётности.",
    source: "Stand / Стойка", reader: "module/rules/mount.mjs (попадание по чётности кубика, руки «Стойка») — по имени Черты скакуна"
  },
  "trait.steed": {
    label: "На Миньоне можно ездить верхом; открывает Трейты скакунов.",
    source: "Steed / Скакун", reader: "module/constants/minion-traits.mjs (requires:\"Steed\") + rules/minion-build.mjs::traitAvailability — Трейты скакунов в генераторе; rules/mount.mjs::minionLacksSteed — предупреждение при посадке"
  },
  "trait.stepchildrenOfTheGods": {
    label: "Максимум Бесчестия −1 (не ниже 1); мутации как у Космодесантника; один кубик на мутации и субмутации.",
    source: "Stepchildren of the Gods / Пасынки Богов",
    reader: "записи Черты: poolMax → infamy (module/apps/infamy-points.mjs) + mutations.asAstartes + mutation.singleDie"
  },
  "trait.stuffOfNightmares": {
    label: "Иммунитет к Усталости/ядам/болезням/радиации/экстрим.температурам/вакууму/Кровотечению/Обескровливанию; не может быть Оглушён; не стареет;",
    source: "Stuff of Nightmares / Существо из Кошмаров",
    reader: "module/rules/stuff-of-nightmares.mjs (hasStuffOfNightmares) — частично: болезни (module/rules/disease-immunity.mjs actorImmuneToDiseaseEffects) и вакуум/Взрывная Декомпрессия (module/rules/vacuum.mjs vacuumApplies/isDecompressionVictim); температуры (combat/temperature-hazard.mjs); Кровотечение/Обескровливание/Оглушение/Отравление/радиация (rules/condition-guards.mjs SON_IMMUNE_CONDITIONS), яды (apps/naga-traits.mjs::poisonImmunitySource); Усталость извне (addFatigue external — Крит, Горение, Удушение, свойства оружия, операция; от своих действий ложится); Критэффекты кроме смерти — карточка урона (combat/damage.mjs sonIgnoresCrit). Текстом: возраст, вторичные Криты (secondary-crit, снижение уровня крита)"
  },
  "trait.servitor": {
    label: "Метка «сервитор»: персонаж без слота Миньона узнаётся целью Бинарного Владычества",
    source: "Servitor / Сервитор (packs-src/traits; корбук стр. 111-113: «Сервиторы, роботы и дроны»)",
    reader: "module/rules/binary-dominion.mjs::isServitorOrRobot (hasServitorRobotMark)"
  },
  "trait.robot": {
    label: "Метка «робот»: персонаж без слота Миньона узнаётся целью Бинарного Владычества",
    source: "Robot / Робот (packs-src/traits; корбук стр. 111-113: «Сервиторы, роботы и дроны»)",
    reader: "module/rules/binary-dominion.mjs::isServitorOrRobot (hasServitorRobotMark)"
  },
  "trait.sturdy": {
    label: "+20 vs Захват/Оглушение, +30 vs сбивание/отбрасывание.",
    source: "Sturdy / Надёжный", reader: "запись Конструктора в паке Черты: resist.sturdy → module/rules/sturdy.mjs sturdyResistMods — combat/grapple.mjs (resistMods Борьбы), combat/knockdown.mjs (Повалить), sheets/tabs/combat.mjs (Напролом). Не смоделировано: Оглушение (нет теста сопротивления), отбрасывание"
  },
  "trait.sureTread": {
    label: "Надёжная Поступь: пешком не больше 3×SPD за Ход — Бег урезан до Натиска на листе, а реально пройденный токеном путь за Ход меряет ядро Foundry и сверяет с потолком (wdbc-l2urs, 25.10.2026): дальше токен не сдвинется («Лимит пути исчерпан»; ГМ, принудительные сдвиги и телепорт проходят, настройка мира «Лимит пути за Ход в бою»); тест Трудного Ландшафта по лучшему из Ловкости и Awareness (P); 3+ Успеха — Ландшафт не замедляет (проверяется только в живой сцене). −1 SPD — запись Движения той же Черты. НЕ покрыто: Трудный Ландшафт зоны (Движение вдвое дороже) в измеренный путь не входит.",
    source: "Sure Tread / Надёжная Поступь",
    reader: "module/rules/squat-traits.mjs sureTreadMovementCap() — module/rules/character/movement.mjs; sureTreadWalkCeiling() — module/combat/path-limit.mjs, module/rules/movement-path.mjs; module/rules/squat-traits.mjs sureTreadTerrainBase() и sureTreadIgnoresTerrain() — module/combat/movement-terrain.mjs"
  },
  "trait.survivor": {
    label: "При провале не-атакующего теста S/T/A/P (и Навыка через них) — кнопка на карточке теста: потратить Очко Бесчестия и преуспеть на 1 Успех. ",
    source: "Survivor / Выживальщик",
    reader: "module/rules/infamy-fail-success.mjs (INFAMY_FAIL_SUCCESS_SOURCES, общий реестр со Змеиным Языком) ← module/sheets/actor-sheet.mjs::_runTest (кнопка), module/apps/infamy-fail-success.mjs (списание Очка)"
  },
  "trait.swarm": {
    label: "Рой: половина урона от обычных атак; уязвим к Blast/Flame.",
    source: "Swarm / Рой", reader: "записи Конструктора в паке Черты: damage.swarmHalf → module/rules/swarm.mjs (module/combat/damage.mjs, половина урона до Поглощения), иммунитет к Состояниям prone и grappling, weaponPropertyImmunity.snare; уничтожение при Ранах ниже 0 вместо Критических — module/combat/damage.mjs (swarmDestroyedNote). Не смоделировано: протискивание, запрет прыжка, Pen естественного оружия"
  },
  "trait.sycophant": {
    label: "+15 к Лояльности хозяина.",
    source: "Sycophant / Подхалим", reader: "запись Конструктора kind:script в паке Черты: при получении +15 к Лояльности Миньона (значение и максимум), откат — warhammer-dbc.mjs (poolApplied.max). Не смоделировано: ускорение лечения хозяина"
  },
  "trait.takeEverything": {
    label: "Преимущество на тесты поиска/оценки трофеев механизировано (wdbc-u0by, решение пользователя: Awareness+Commerce) — kind:\"reroll\"×2, на ЛЮБЫЕ тесты этих Навыков. «Несёт до веса Ношения независимо от разгрузки, всё как на удобных» — окно Разгрузки снимает неудобство слотов (Quick Draw доступен) и поясняет, что неразмещённое несётся; предел — вес Ношения, его считает общий Перевес. Слоты разгрузки система и так не навязывает (неразмещённое не штрафуется) — для прочих персонажей это ручное правило стола.",
    source: "Take Everything / Забирай Всё",
    reader: "module/rules/item-rules.mjs (kind:\"reroll\" → rollMode-правило общего реестра); module/constants/rig.mjs rigManagerData({takeEverything}) ← apps/rig-manager.mjs"
  },
  "trait.theBloodOfHeroes": {
    label: "Раз/битву за Свободное действие тест W+10: при успехе — Unnatural Characteristic (+1) на выбор до конца битвы.",
    source: "The Blood of Heroes / Кровь Героев", reader: "запись Конструктора в паке Черты: capability fate.bloodOfHeroes + кнопка → module/combat/fate-abilities.mjs useBloodOfHeroes (временный ActiveEffect Unnatural +1, снятие в конце боя — hooks.mjs), правило module/rules/fate-abilities.mjs"
  },
  "trait.theInevitable": {
    label: "При попадании в рукопашной за Очко Судьбы — состязание W+20 vs W+0; при успехе все атаки им и союзниками по этой цели в след.",
    source: "The Inevitable / Неизбежное", reader: "ПРАВИЛО СТОЛА до задачи Sahara 32-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.theOldDays": {
    label: "Обезоружив противника — сразу безоружный удар. +20 vs Snare/Monofilament. Переброс физ. избегания против зверей/чудовищ.",
    source: "The Old Days / Старые Деньки", reader: "ПРАВИЛО СТОЛА до задачи Sahara 32-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.thePredictedSolution": {
    label: "Раз/раунд, когда враг избегает его атаку или он промахнулся — реакция + тест W−30 (как манифестация): превращает свои провалы в успехи,",
    source: "The Predicted Solution / Предсказанное Решение", reader: "ПРАВИЛО СТОЛА до задачи Sahara 32-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.theQuickAndTheDead": {
    label: "+2 к Инициативе; Избегание атак Орды.",
    source: "The Quick and The Dead / Быстрые и Мёртвые",
    reader: "ActiveEffect system.initiative +2; остальное — возможность horde.singleTargetImmune на Черте (module/rules/horde-single-target.mjs)"
  },
  "trait.theSilentGuard": {
    label: "Игнорирует требования по характеристикам для Миньонов-машин из психокости; погибшего миньона воскрешает за смену.",
    source: "The Silent Guard / Безмолвная Стража", reader: "ПРАВИЛО СТОЛА до задачи Sahara 32-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.thrallWyrd": {
    label: "Monodevotant и Psyker (PR 0); принимает на себя Феномен и Прорыв Варпа ценой жизни.",
    source: "Thrall-Wyrd / Тралл-Вирд", reader: "РЕАЛИЗОВАНО (Sahara 32-dbc-114): записи Конструктора на Черте; принятие Феномена/Прорыва хозяина — combat/thrall-wyrd.mjs (кнопка на карточке манифестации, sheets/tabs/psychic.mjs); что остаётся вручную — в notes Черты"
  },
  "trait.toxic": {
    label: "Естественное оружие получает Toxic (X): запись Механики kind:attackProp на самой Черте (apScope:unarmed).",
    source: "Toxic / Токсичный (X)", reader: "запись kind:attackProp в паке Черты → module/rules/item-rules.mjs grantWeaponProp → module/rules/resolve-test.mjs weaponPropsFromRules; побочный эффект — module/combat/damage.mjs"
  },
  "trait.undying": {
    label: "Иммунитет ядам/болезням; не умирает мгновенно.",
    source: "Undying / Неумирающий", reader: "запись Конструктора в паке Черты: capabilities poison.immune и defence.diseaseEffectsImmune; «не умирает сразу» — combat/undying.mjs (кнопка «Констатировать смерть» ставит Без сознания на 1d5 Раундов, конец своего Хода: отрицательные Раны −7 и выше — приходит в себя, срок вышел — смерть). при умирании «Исцеление» за Бесчестие идёт сперва в Отрицательные Раны (apps/infamy-points.mjs), подъём до −7 приводит в себя сразу (hooks.mjs, updateActor). Не нуждается в воздухе — env.noBreath"
  },
  "trait.unnaturalCharacteristic": {
    label: "+X к Бонусу выбранной Характеристики; дополнительно +½X (окр.▼) степени успеха на ВСЕ успешные тесты по ней (не только встречные); в проигранном (по сырым Успехам) встречном тесте против стороны без этого Трейта — исход гасится до ничьей-по-Пределу (margin 1).",
    source: "Unnatural Characteristic / Сверхъестественная Характеристика (X)",
    reader: "module/rules/unnatural-characteristic.mjs (unnaturalRating/unnaturalDegreeBonus/hasUnnaturalCharacteristic — по имени трейта «Unnatural …», не по одному факту charBonus), module/rules/kind-outcome.mjs (бонус степени в baseDeg, unnaturalLine; mine.unnatural/theirs.unnatural → module/rules/test-kind.mjs::resolveOpposed тай-брейк), module/sheets/actor-sheet.mjs (_resolveOpposedAuto/_sendOpposedRequest/_maybePostOpposedComparison — соперник известен по документу; ручной ввод Порога/Броска — галочка «Соперник владеет…» в #opposed-block, test-kind-widget.mjs). Не покрыто: собственный бонус степени соперника при ручном вводе его чисел (не его тай-брейк, а его +½X к ЕГО степени) — вводится вручную вместе с его Порогом/Броском, как и раньше."
  },
  "trait.unnaturalSenses": {
    label: "Чувства на дистанции X м, круговой обзор.",
    source: "Unnatural Senses / Сверхъестественные Чувства (X)",
    reader: "module/rules/item-rules.mjs (CAPABILITY_OVERRIDES — вытесняет conditions.blinded, rules/library/conditions.mjs), module/rules/blindness.mjs (hasAlternativeSenses/suffersBlindness — окно атаки, Трудный Ландшафт, «атаки по Ослеплённому Незримые» в combat/attack.mjs). «все штрафы Ослепления игнорируются» (wdbc-x1nz.2.89); круговое восприятие на X м (стены держат) — module/rules/perception.mjs::perceives (свидетели Атраментара, Живой Стяг)"
  },
  "trait.unruly": {
    label: "Непоглощённый урон скакуну — тест Акробатики или выпадение из седла.",
    source: "Unruly / Непослушный", reader: "module/combat/damage.mjs (кнопка теста удержания в карточке урона скакуна, rules/mount.mjs::unrulyRiders) → hooks.mjs .wh-unruly-saddle-btn → combat/mount.mjs::showMountDamageTest"
  },
  "trait.unstableGenome": {
    label: "Урон в Характеристики усиливается на +1 (плюс ещё +1 за каждую доп. адаптацию).",
    source: "Unstable Genome / Нестабильный Геном",
    reader: "module/rules/splice-adaptations.mjs (unstableGenomeBonus = 1 + адаптации сверх трёх) → module/combat/char-damage.mjs::applyCharDamage (единая точка урона в Характеристики, в чат — «+N Нестабильный Геном», combat/char-damage-button.mjs) , Прижигание (sheets/tabs/healing.mjs::applyCauterize идёт через applyCharDamage) и Импровизированная Руна (rules/sigillite-runes.mjs) — общая арифметика в rules/char-damage-bonus.mjs"
  },
  "trait.vanityUnbound": {
    label: "Hatred (Наги) распространяется на мутантов-змей — цель «Мутант-змея» у Таланта из расы (rules/talent-targets.mjs, TARGET_FEATURES.snakeMutation); −20 к социальным тестам против змееподобных (Нага, Сслит, мутант-змея) — само, по выделенной цели; Командование не доходит (command.cannotReceive)",
    source: "Vanity Unbound / Безграничное Тщеславие",
    reader: "module/rules/library/naga.mjs (naga.vanityUnbound.serpentineSocial, предикат targetSerpentine); module/combat/command-state.mjs::refusesCommand"
  },
  "trait.warpGifted": {
    label: "Врождённая психосила.",
    source: "Warp Gifted / Одарённый Варпом", reader: "module/combat/warp-gifted.mjs::useWarpGifted (кнопка Черты: психосила, Характеристика теста W или другая по решению ГМа, без Daemonic — отказ) → module/sheets/tabs/psychic.mjs::executePsychotest (opts.castChar, opts.warpGifted); rules/warp-gifted.mjs"
  },
  "trait.warpInstability": {
    label: "Может быть изгнан в Варп при уроне.",
    source: "Warp Instability / Варп-Нестабильность", reader: "запись Конструктора в паке Черты: capability wounds.warpInstability (module/combat/warp-instability.mjs: отметки в module/combat/damage.mjs, тест в конце Хода — module/hooks.mjs, изгнание при Ранах ниже 0). Не смоделировано: вариант Завесы (тесты при любом действии при отрицательном Истончении)"
  },
  "trait.warpWeapon": {
    label: "Естественное оружие получает свойство Warp Weapon (поглощение по W.b вместо брони): запись Механики kind:attackProp на самой Черте.",
    source: "Warp Weapon / Варп-Оружие", reader: "запись kind:attackProp в паке Черты → module/rules/item-rules.mjs grantWeaponProp → module/rules/resolve-test.mjs weaponPropsFromRules; урон — module/combat/damage.mjs; тест test/rules/natural-weapon-traits.test.mjs"
  },
  "trait.warTrained": {
    label: "Управление без рук, кроме скорости Натиска и Бега.",
    source: "War-Trained / Боевая Тренировка", reader: "module/rules/mount.mjs (handsNeeded: 0 рук, кроме Натиска и Бега) — по имени Черты скакуна"
  },
  // ── Черты: packs-src/traits/Книга_Пустоты — Фаза 2, capability-документация ──
  "trait.knigaPustoty.navigatorSGen": {
    label: "НЕ получает Порчу от Варп-Шока (на другие источники Порчи не распространяется). Может брать Силы навигаторов и таланты раздела «Ген Навигато…",
    source: "Navigator's Gen / Ген Навигатора", reader: "РЕАЛИЗОВАНО (Sahara 32-dbc-114): механика — записи Конструктора на Черте в паке и их читатели; что сделано и что остаётся вручную — в notes Черты"
  },
  // ── Черты: packs-src/traits/Трейты_рас — Фаза 2, capability-документация ──
  "trait.treytyRas.acrobaticMastery": {
    label: "Полудвижение SPD×2, Полное SPD×4, Натиск SPD×8, Бег SPD×14 (со Sprint — удвоение самого Бега, SPD×28). +2 Реакции.",
    source: "Acrobatic Mastery / Акробатическое Мастерство", reader: "РЕАЛИЗОВАНО ЧАСТИЧНО (27.10.2026, Sahara task-bbe1, только дальность Движения): Полудвижение SPD×2, Полное ×4, Натиск ×8, Бег ×14 (со Спринтом Бег ×28 — sprintRun) считает ЛИСТ (system.movement.*); прочие эффекты Черты НЕ смоделированы. module/rules/speed-multipliers.mjs (таблица множителей) → module/rules/character/movement.mjs::prepareMovementDerived"
  },
  "trait.treytyRas.clearMind": {
    label: "При обучении Пути от более опытного: +30 к тесту I/Logic в конце и ×2 успехи. При обучении других: +60 к Trade(Instructor)(I) (÷2, если ученик не на том же Пути). Реализована ТОЛЬКО вторая половина (учитель обучает Навыку/Таланту — обычный курс Обучения). ПЕРВАЯ половина («обучение Пути») НЕ реализована: Пути Аэльдари (module/constants/aeldari-paths.mjs, system.paths) не покупаются за опыт вообще — нет цены, которую мог бы обосновать/оплатить этот курс, и «Путь» не входит в виды цели движка Обучения (только Навык/Талант/Характеристика).",
    source: "Clear Mind / Чистый Разум",
    reader: "module/rules/training-advantage.mjs::hasClearMind/sharePath/clearMindTeachBonus — module/apps/craft-workshop.mjs::_finishTrainingCourse"
  },
  "trait.treytyRas.craftworldCitizen": {
    label: "Trade на 1 ступень дружественнее. Персонаж начинает с 2 Путями на уровне «Следующий».",
    source: "Craftworld Citizen / Житель Мира-Корабля", reader: "ПРАВИЛО СТОЛА до задачи Sahara 12-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.treytyRas.discordant": {
    label: "Аура W.b×3 м — поле Дискорданта (Haywire (7) для электрики).",
    source: "Discordant / Дискордант",
    reader: "запись kind:aura → Черта-метка «В Поле Дискорданта» (discordant.field), правила — module/rules/null-zones.mjs"
  },
  "trait.treytyRas.distortedBody": {
    label: "Не нуждается в еде, воде, сне; иммунитет к обычным и сверхъестественным болезням; не страдает от погодного жара/холода (но не от огнемёта/кр…",
    source: "Distorted Body / Искажённое Тело", reader: "записи Конструктора в паке Черты: defence.diseaseEffectsImmune (rules/disease-immunity.mjs), healing.astartes. Не смоделировано: еда/вода/сон, погодный жар/холод, наркотики/яды, укачивание, Concussive, d20 Кровотечения, +1d3 к Очкам Судьбы"
  },
  "trait.treytyRas.dorchacarrec": {
    label: "Взаимный +10 на Атаку и W с демонами Слаанеш. −20 на сопротивление одержимости и больше Cor.",
    source: "Dorchacarrec / Тёмная Душа", reader: "ПРАВИЛО СТОЛА до задачи Sahara 12-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.treytyRas.drasii": {
    label: "Игнорирует страх (включая сверхъест. ужас) и свойства Daemonic/Daemonic Presence/From Beyond/Stuff of Nightmares врагов.",
    source: "Drasii / Житель Тьмы", reader: "запись Конструктора в паке Черты: fear.immune (combat/fear.mjs). Не смоделировано: игнор вражеских Черт Daemonic/Daemonic Presence/From Beyond/Stuff of Nightmares, тёмное зрение, аура холода, тень, Губительное Пламя"
  },
  "trait.treytyRas.druchiiten": {
    label: "Доп. Реакция; +4 к Инициативе (3 броска, лучший); избегает атак Орды/«Троек» как одиночные (теряется при Размере 2+).",
    source: "Druchiiten / Друкхарийское Тело", reader: "module/rules/initiative.mjs (3 броска) + эффект +1 Реакция в паке Черты"
  },
  "trait.treytyRas.eldarten": {
    label: "Доп. Реакция; инициатива — 3 броска, лучший, +4 к Инициативе. Psyniscience с ½ штрафов (Mastery → трейт Warp Sight).",
    source: "Eldarten / Эльдарское Тело", reader: "module/rules/initiative.mjs (3 броска) + эффект +1 Реакция в паке Черты"
  },
  "trait.treytyRas.godless": {
    label: "Нет Очков Судьбы и Очков Бесчестья (нет Покровительства). Для талантов, требующих ОБ, тратит Очки Боли по уровню таланта.",
    source: "Godless / Безбожник", reader: "ПРАВИЛО СТОЛА до задачи Sahara 12-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.treytyRas.hulking": {
    label: "Оружие Легиона как Космодесантник и −10 с оружием не под Легион — Черта выдаёт возможность weapons.legion (этот ключ сам не выдаётся). Доводка брони Легиона «как от мутации» — Мастерская, проект Крафта брони с галочкой «Доводка под мутанта» (+10, свой Банк; constants/craft.mjs::mutantFitBaseBank, wdbc-x1nz.4); сама Черта её не запускает.",
    source: "Hulking / Громила (Легион)",
    reader: "через weapons.legion — module/rules/legion-fit.mjs"
  },
  "trait.treytyRas.illiengau": {
    label: "−15 на Мораль/Шок/Командование против последователей Слаанеш; −15 на сопротивление одержимости и больше Порчи;",
    source: "Illiengau / Древний Рок", reader: "ПРАВИЛО СТОЛА до задачи Sahara 12-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.treytyRas.mercenaryLoyalty": {
    label: "Не предаёт нанимателя. Наниматель или уважаемый персонаж получает +30 на Командование Сслитом;",
    source: "Mercenary Loyalty / Наёмничья Верность", reader: "ПРАВИЛО СТОЛА до задачи Sahara 12-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.treytyRas.myriadMasks": {
    label: "Выберите ОДНУ маску (меняется раз в месяц с согласия Мастера Труппы/Цегораха): Маска Света — +3 к SPD и Инициативе;",
    source: "Myriad Masks / Мириада Масок", reader: "ПРАВИЛО СТОЛА до задачи Sahara 12-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.treytyRas.nonImperial": {
    label: "Навыки Знаний об Империуме враждебны при покупке; до Forbidden Lore (Mon-Keigh)+0 все имперские знания стоят вдвое.",
    source: "Non Imperial / Не Имперец", reader: "ПРАВИЛО СТОЛА до задачи Sahara 12-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.treytyRas.pariah": {
    label: "Аура W.b×3 м — Пустота Парии.",
    source: "Pariah / Пария",
    reader: "запись kind:aura → Черта-метка «В Пустоте Парии» (pariah.void) + pariah.self, правила — module/rules/null-zones.mjs, rules/library/null-zones.mjs"
  },
  "trait.treytyRas.powerOfSouls": {
    label: "Когда Иннари кого-либо убивает или кто-то умирает в радиусе 10 м — тест W+20, при успехе +1 Мёртвое Могущество (макс. W.b×3).",
    source: "Power of Souls / Сила Душ", reader: "ПРАВИЛО СТОЛА до задачи Sahara 12-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.treytyRas.reignCraving": {
    label: "+10 на социальные тесты ради власти, свержения или предательства. Вдвое снижает штрафы соц. тестов, пока участвует в заговоре.",
    source: "Reign Craving / Жажда Власти", reader: "запись Конструктора в паке Черты: kind:testMod (область social, +10, галочка в окне социального теста — module/rules/item-rules.mjs). Не смоделировано: вдвое меньшие штрафы при заговоре, бонус Inf"
  },
  "trait.treytyRas.speakNotUntoTheAlien": {
    label: "При общении с людьми считается мутантом: −20 на общение (взаимно). Другие мутанты относятся дружелюбнее.",
    source: "Speak Not Unto The Alien / С Чужаком Ты Не Заговори", reader: "запись Конструктора в паке Черты: kind:testMod (область social, −20, галочка в окне социального теста). Не смоделировано: взаимность, дружелюбие других мутантов"
  },
  "trait.treytyRas.sslythPhysiology": {
    label: "Иммунитет к ядам, пост-эффектам и зависимости от наркотиков. +15 к максимуму Ран; лечится как Космодесантник и дополнительно +1 Рана в сутки…",
    source: "Sslyth Physiology / Физиология Сслита", reader: "записи Конструктора в паке Черты: kind:wounds (+15 к максимуму Ран), poison.immune, drugs.afterEffectAddictionImmune, healing.astartes, healing.extraWoundDaily, bleeding.selfStanchTurnStart, defence.tortureImmune (те же читатели, что у Изуверской Физиологии Наги). Не смоделировано: Инициатива +4, одиночный счёт против Орды, хвост-руки, Unnatural Senses, защита от ментальных воздействий, холод"
  },
  "trait.treytyRas.thePriceOfImmortality": {
    label: "При гибели Гемункулы Кабала/Ковена/Культа возвращают друкхари из мёртвых: каждую главу −2d5 Inf за услуги. Невозможно при Выжигании Души,",
    source: "The Price of Immortality / Цена Бессмертия", reader: "ПРАВИЛО СТОЛА до задачи Sahara 12-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.treytyRas.theReborn": {
    label: "Может использовать архетипы и элитные архетипы любых эльдар. Нет штрафов от Illiengau и Dorchacarrec. Автоуспех на тесты против Страха,",
    source: "The Reborn / Перерождённые", reader: "записи Конструктора в паке Черты: fear.immune, suppression.immune, defence.tortureImmune. Не смоделировано: архетипы любых эльдар, снятие штрафов Illiengau/Dorchacarrec, автоуспех против Шока и запугивания, душа/Иннеад, потеря Cor, Камень Душ"
  },
  "trait.treytyRas.throughThePain": {
    label: "Может развивать Psyniscience как враждебный навык (видит лишь тяжелораненых/в страхе, радиус P м). За Реакцию впитывает страдания (крит.",
    source: "Through the Pain / Через Боль", reader: "записи Конструктора в паке Черты: capability pain.absorb + кнопка kind:script → module/apps/absorb-pain.mjs (правило — module/rules/absorb-pain.mjs); сам пул Очков Боли — по расе, module/rules/character.mjs (painActive). Не смоделировано: Psyniscience-враждебный навык, условие крит. эффекта боли, Боль = Бесчестье в нуль-поле, выжигание Боли, траты по уровню Таланта"
  },
  "trait.treytyRas.unnaturalX": {
    label: "+X к Бонусу выбранной из S/T/A/P; дополнительно +½X (окр.▼) степени успеха на все успешные тесты по ней. Укажите в авто-эффектах.",
    source: "Unnatural (выбор) (X) / Сверхъестественная (выбор) (X)", reader: "module/rules/unnatural-characteristic.mjs + module/rules/kind-outcome.mjs; +X к Бонусу — rules/character.mjs traitCharBonus"
  },
  "trait.treytyRas.untouchable": {
    label: "Иммунитет к ритуалам, феноменам и прорывам. Душу нельзя схватить, удержать или выжечь — её спасает Цегорах.",
    source: "Untouchable / Неприкосновенные", reader: "записи Конструктора в паке Черты: possession.immune (module/apps/possession-attack.mjs) и shield.ignoreDaemon (module/combat/damage.mjs _attackerIgnoresDaemonShield). Не смоделировано: ритуалы/феномены/прорывы, Fear демонов, Черты и свойства демонов, защита души"
  },
  "trait.treytyRas.willOfCegorach": {
    label: "Талант Bastion of Iron Will; может использовать W.b вместо PR. Игнорирует иммунитет к психосилам от трейта From Beyond.",
    source: "Will of Cegorach / Воля Цегораха", reader: "ПРАВИЛО СТОЛА до задачи Sahara 12-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.treytyRas.wrackSBody": {
    label: "Не носит немодифицированную броню (но Size 0). Best.Q Инъекторы в руках; постоянно имеет Best.Q Аптечку, Good.Q Комби-Инструмент,",
    source: "Wrack’s Body / Тело Развалины", reader: "ПРАВИЛО СТОЛА до задачи Sahara 12-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.treytyRas.x": {
    label: "From Beyond. Natural Weapons (A.b, Кулаки; Proven 3, Extreme 8). Nimble (+10). Soul-Bound (Цегорах, защита Чёрной Библиотеки).",
    source: "Дары Цегораха / Базовые Черты Арлекина", reader: "ПРАВИЛО СТОЛА до задачи Sahara 12-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  // ── Таланты субрас Зверолюда (packs-src/talents/Субрасы_Зверолюдов) — до
  //    сверки главы I (28.09.2026) лежали Чертами и выдавались субрасой
  //    даром; книга даёт к ним только ДОСТУП (Уровень 3, Требования).
  "subrace.khorngor.rage": {
    label: "Каждый раз, получая урон, оскорбления или угрозы, тест W+10, или Ярость (можно намеренно провалить). Движок видит только урон; оскорбления и угрозы — за столом.",
    source: "Субраса Кхорнгор",
    reader: "module/combat/beastman-subrace.mjs::khorngorRageTest ← module/combat/damage.mjs (applyDamageToActor)"
  },
  "talent.beastmanSubrace.slaangorFiendblood": {
    label: "Раз за бой или сцену после завершения рукопашной атаки — ещё одна атака с той же базой (в т.ч. с нескольких рук).",
    source: "Slaangor Fiendblood / Слаангор Извергкровка",
    reader: "запись Таланта kind:script (раз за бой) — отметка использования и напоминание в чате; саму атаку игрок делает обычной кнопкой"
  },
  "talent.beastmanSubrace.pestigorMourner": {
    label: "Раз за бой или сцену после получения непоглощённого урона — уменьшить его до 1 и на 1 Раунд удвоить T.b в поглощении.",
    source: "Pestigor Mourner / Пестигор Плакальщик",
    reader: "module/combat/beastman-subrace.mjs (mournerOffer, mournerTb) ← module/combat/damage.mjs (applyDamageToActor: после расчёта непоглощённого урона и в T.b поглощения)"
  },
  "talent.beastmanSubrace.khorngorButcher": {
    label: "Запас кубиков: 1 за Hatred 2-го уровня и 1 за 2 Hatred 1-го; до ½ W.b кубиков урона к атаке с S.b; восстанавливаются в конце боя.",
    source: "Khorngor Butcher / Кхорнгор Мясник",
    reader: "module/rules/beastman-subrace.mjs (butcherPool/…) — module/combat/beastman-subrace.mjs (butcherStatus, addButcherDice) — кнопка .wh-butcher-btn на карточке рукопашного попадания (combat/attack-card.mjs, hooks.mjs)"
  },
  "talent.beastmanSubrace.tzaangorEnlightened": {
    label: "Часовой ритуал без тестов — Диск Тзинча под управлением, как ритуал Трансформации Диска; 3d10 урона в W.",
    source: "Tzaangor Enlightened / Тзаангор Просвещённый", reader: "module/combat/ritual-talents.mjs::useTzaangorDisc — Диск Тзинча и 3d10 урона в W"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Архимаг — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.arhimag.magusSupreme": {
    label: "Тонкий контроль над ненадёжными силами Варпа. Феномены (но не Прорывы), вызванные им самим, не воздействуют на него,",
    source: "Magus Supreme / Высший Магус", reader: "РЕАЛИЗОВАНО (21.11.2026): module/combat/archmagus.mjs::useMagusSupreme + combat/psyker-elite-hooks.mjs::eliteManifestAfter (строка Феномена)"
  },
  "trait.elitnyeArhetipy.arhimag.masteryOfForm": {
    label: "Полезные мутации — знак благосклонности Тзинча. Потратив 9 часов на медитацию и Очко Бесчестия, может тестом For.",
    source: "Mastery of Form / Мастерство Формы", reader: "РЕАЛИЗОВАНО (21.11.2026): module/combat/archmagus.mjs::useMasteryOfForm"
  },
  "trait.elitnyeArhetipy.arhimag.wizardStaff": {
    label: "Посох — фокус и проводник психической силы. Вооружённый психосиловым посохом в двуручном хвате,",
    source: "Wizard Staff / Чародейский Посох", reader: "РЕАЛИЗОВАНО (21.11.2026): module/combat/archmagus.mjs::useWizardStaff / wizardStaffTestBonus → combat/psyker-elite-hooks.mjs::eliteManifestEpr"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Архимагос — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.arhimagos.doctrinaImperative": {
    label: "Машинные слуги — продолжение его воли; может на ходу калибровать их прицелы и актуаторы.",
    source: "Doctrina Imperative / Доктрина Императив", reader: "ЧАСТИЧНО: combat/archmagos.mjs::useDoctrinaCalibration (±3×I.b слугам до следующего Хода); машинным слугам под активным Присутствием — все три эффекта Присутствия и Прикрытие +3 (rules/command-effects.mjs::doctrinaPresence), Таланты Double Team и Target Selection (источник doctrinaImperative, combat/command-state.mjs); предел ассистентов Мастерской ×2 (rules/archmagos-talents.mjs::craftAssistantCap). За столом: общие чувства слуг"
  },
  "trait.elitnyeArhetipy.arhimagos.masterpieceFrame": {
    label: "Оборудован восемью элементами бионики или кибернетики Best.Q на выбор игрока и может заменить их особые свойства от Качества на любые подход…",
    source: "Masterpiece Frame / Фрейм Шедевра", reader: "packs-src Masterpiece Frame: equipment choice 8 имплантов Best.Q; rules/mechanicus-craft.mjs (+30 и Банк вдвое в Мастерской, apps/craft-workshop.mjs)"
  },
  "trait.elitnyeArhetipy.arhimagos.voiceOfOmnissiah": {
    label: "Командные протоколы опираются на глубочайшие базы кода. Распространяет эффект Таланта Binary Dominion на всех персонажей с Имплантами Механи…",
    source: "Voice of Omnissiah / Глас Омниссии", reader: "запись Конструктора (testMod +30 к социальным Навыкам); Binary Dominion на Импланты Механикум — module/rules/binary-dominion.mjs::hasVoiceOfOmnissiah"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Архонт — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.arhont.lordOfTheSpiresOfCommoragh": {
    label: "В расчёте всего считается имеющим на +30 Inf больше. Любые друкхари, бывшие в Коммораге при его возвышении, автоматически узнают персонажа,",
    source: "Lord of the Spires of Commoragh / Владыка Шпилей Комморага", reader: "ПРАВИЛО СТОЛА, механики нет (решение владельца 14.11.2026): кнопка-памятка kind:script на Черте пишет её текст в чат; применяет и считает ГМ"
  },
  "trait.elitnyeArhetipy.arhont.oldFeelings": {
    label: "Больше не получает Очки Боли от обычных условий — только от смерти тысячи рабов в агонии,",
    source: "Old Feelings / Старые Ощущения", reader: "ПРАВИЛО СТОЛА, механики нет (решение владельца 14.11.2026): кнопка-памятка kind:script на Черте пишет её текст в чат; применяет и считает ГМ"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Берсерк_Кхорна — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.berserkKhorna.avatarOfSlaughter": {
    label: "Раз за бой в конце своего Хода может потратить Очко Бесчестия, чтобы направить кровожадность в одного противника в пределах видимости.",
    source: "Avatar of Slaughter / Аватар Резни", reader: "module/combat/avatar-of-slaughter.mjs + rules/library/core.mjs::avatarOfSlaughter.penalty (wdbc-sk8s, перенесено wdbc-shr); манёвры-Состязания — область contest (rules/resolve-test.mjs, combat/techniques.mjs), Sahara 1-54b9"
  },
  "trait.elitnyeArhetipy.berserkKhorna.butcherSNails": {
    label: "Импланты гложут разум, держа на границе боевого безумия. Может входить в Ярость свободным действием, неограниченное число раз за бой.",
    source: "Butcher's Nails / Гвозди Мясника", reader: "module/combat/frenzy.mjs::hasButchersNails (wdbc-sk8s); см. ability.butchersNails (Sahara 1-54b9)"
  },
  "trait.elitnyeArhetipy.berserkKhorna.unstoppableWrath": {
    label: "Раз за Раунд может пройти тест T+0, чтобы проигнорировать Критические Эффекты ранений, Оглушения,",
    source: "Unstoppable Wrath / Неостановимый Гнев", reader: "см. ability.unstoppableWrath (Sahara 1-54b9)"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Бичеватель — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.bichevatel.bornForHeights": {
    label: "При взятии архетипа получает 4 или Inf.b+1 (что выше) Очков имплантов, где 1 редкость = 1 очко.",
    source: "Born for Heights / Рождены Для Высоты", reader: "ПРАВИЛО СТОЛА до задачи Sahara 20-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.elitnyeArhetipy.bichevatel.corporateEthics": {
    label: "Получает Hatred против любого, кто пытался убить или убил другого бичевателя, даже если знает об этом лишь понаслышке.",
    source: "Corporate Ethics / Корпоративная Этика", reader: "ПРАВИЛО СТОЛА, механики нет (решение владельца 14.11.2026): кнопка-памятка kind:script на Черте пишет её текст в чат; применяет и считает ГМ"
  },
  "trait.elitnyeArhetipy.bichevatel.vulturesOfCommorragh": {
    label: "Вооружаясь тяжёлым оружием и нося призрачную броню, получает свойство Auto-Stabilized на всё друкхарийское стрелковое оружие.",
    source: "Vultures of Commorragh / Стервятники Комморры", reader: "ПРАВИЛО СТОЛА до задачи Sahara 20-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Броненосец — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.bronenosets.divinePlate": {
    label: "Носит несъёмную тяжёлую броню AP 8/10/8/8, которая ведёт себя как Трейт Natural Armour. Не нуждается в еде,",
    source: "Divine Plate / Божественные Латы", reader: "записи Конструктора: kind:armour 8/10/8/8, env.noBreath, env.vacuumImmune; еда/вода/сон — стол"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Вампир — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.vampir.pactProtection": {
    label: "Трейт From Beyond вызван связью его души с демоническим патроном, и (по крайней мере изначально) его разум не сильно отличается от человечес…",
    source: "Pact Protection / Защита Пакта", reader: "module/hooks.mjs гейт Теста Сопротивления → rules/pact-traits.mjs pactProtectionNote (карточка для Телепатии по носителю)"
  },
  "trait.elitnyeArhetipy.vampir.soulDrinker": {
    label: "Когда укус опускает W жертвы до 0, та умирает, а Вампир получает дополнительно ½W.b (окр.",
    source: "Soul Drinker / Испивающий Души", reader: "module/combat/pact-traits.mjs useSoulDrinker (пул thirst, healActor, fatigueChangeFields)"
  },
  "trait.elitnyeArhetipy.vampir.supremeAvarice": {
    label: "Получает неизлечимое ментальное расстройство «Перфекционизм» на Тяжести −2, и его Тяжесть не может опуститься ниже −2.",
    source: "Supreme Avarice / Высшая Алчность", reader: "ЧАСТИЧНО (19.11.2026): kind:script scriptOnGrant на Черте — sheets/tabs/disorders.mjs::grantStartingDisorder кладёт неизлечимое расстройство с нижним пределом Тяжести. Остальной текст Черты — памятка в чат, ведёт ГМ"
  },
  "trait.elitnyeArhetipy.vampir.theThirst": {
    label: "Пробив укусом броню цели, имеющей душу, может выпить её кровь (или аналог, вплоть до машинного масла или реакторной жидкости мутанта-механои…",
    source: "The Thirst / Жажда", reader: "ЧАСТИЧНО: пул Жажды — запись kind:resourcePool (module/rules/resource-pools.mjs, PR #583); урон варп-оружия в Жажду (пункт за 5 Ран, расход вверх) и тест T+10 на Оглушение — module/combat/thirst-warp.mjs из module/combat/damage.mjs (Sahara 583-5-t-10). Видимость для Warp Sight — ведёт ГМ"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Варп_Кузнец — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.varpKuznets.ironCage": {
    label: "Техно-арканные инструменты доспеха заарканивают демонов петлями эфирных излучателей и нуль-полей.",
    source: "Iron Cage / Железная Клеть", reader: "см. ability.ironCage (Sahara 1-54b9)"
  },
  "trait.elitnyeArhetipy.varpKuznets.mechanicumImplants": {
    label: "Варп-Кузнец имеет полный комплект имплантов Механикум.",
    source: "Mechanicum Implants / Импланты Механикум", reader: "см. ability.mechanicumImplants — module/combat/warpsmith.mjs::syncMechanicumImplants (Sahara 1-54b9)"
  },
  "trait.elitnyeArhetipy.varpKuznets.warpforgedPlate": {
    label: "Доспех — больше чем силовая броня. Закалённый в пламени Варпа и эфирной крови демонов, слился с полумеханической плотью и стал новой кожей.",
    source: "Warpforged Plate / Закалённые Варпом Латы", reader: "см. ability.warpforgedPlate (Sahara 1-54b9)"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Ведьма — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.vedma.gladiatorsOfCommoragh": {
    label: "Вооружённая примитивным оружием друкхари или метательным (кроме гранат), при успешном попадании (после щитов) может нанести себе непоглощённ…",
    source: "Gladiators of Commoragh / Гладиаторы Комморага", reader: "ПРАВИЛО СТОЛА до задачи Sahara 20-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.elitnyeArhetipy.vedma.strikingPerformance": {
    label: "Полное Движение на SPD×3, Натиск на SPD×6, Бег на SPD×12. Не ограничена полудвижением при движении через Reaper,",
    source: "Striking Performance / Разящее Представление", reader: "РЕАЛИЗОВАНО ЧАСТИЧНО (27.10.2026, Sahara task-bbe1, только дальность Движения): Полное Движение SPD×3, Натиск ×6, Бег ×12 считает ЛИСТ (system.movement.*); снятие ограничения Жнеца и прочие эффекты Черты НЕ смоделированы. module/rules/speed-multipliers.mjs (таблица множителей) → module/rules/character/movement.mjs::prepareMovementDerived"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Ветеран_Долгой_Войны — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.veteranDolgoyVoyny.adaptation": {
    label: "Может получить Трейт любого из стартовых Архетипов, кроме Трейтов Нумена (взятие Трейта Еретека требует сначала раздобыть Импланты Механикум…",
    source: "Adaptation / Адаптация", reader: "РЕАЛИЗОВАНО (21.11.2026, Sahara 11-dbc-114): ИЛИ-группа Конструктора на Черте — окно выбора Черты стартового Архетипа (без Нумена); оговорки — в notes Черты"
  },
  "trait.elitnyeArhetipy.veteranDolgoyVoyny.archenemy": {
    label: "Может перебрасывать все броски на распознание Имперского вооружения, техники, снаряжения, технологии, тактики и геральдики.",
    source: "Archenemy / Архивраг", reader: "ПРАВИЛО СТОЛА, механики нет (решение владельца 14.11.2026): кнопка-памятка kind:script на Черте пишет её текст в чат; применяет и считает ГМ"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Виткис — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.vitkis.allKnowing": {
    label: "Духовная связь с Владыкой Войны даёт несравнимые знания о всех инструментах и техниках войны.",
    source: "All-Knowing / Всеведающий", reader: "ПРАВИЛО СТОЛА, механики нет (решение владельца 14.11.2026): кнопка-памятка kind:script на Черте пишет её текст в чат; применяет и считает ГМ"
  },
  "trait.elitnyeArhetipy.vitkis.bloodFather": {
    label: "Личным примером и мудрым советом ведёт своих последователей в бой. Считает все Таланты группы Лидерство дружественными,",
    source: "Blood Father / Отец Крови", reader: "записи Конструктора (aptOverride) и пул bloodFather; только на Командование — module/rules/resource-pools.mjs::poolAllowsTest"
  },
  "trait.elitnyeArhetipy.vitkis.warSeer": {
    label: "Раз в Ход за свободное действие может сконцентрировать своё боевое всеведение на одном персонаже в том же бою и пройти тест Common Lore(War)…",
    source: "War Seer / Провидец Войны", reader: "module/combat/vitkis.mjs::useWarSeer (тест и распределение Успехов) → module/rules/vitkis-talents.mjs (эффекты); «Не обмануть»: Финт против Виткиса проигран без броска (module/combat/opposed-contest.mjs::resolveResistClick, module/rules/vitkis-talents.mjs::warSeerUndeceivable; Sahara 586-961c), прочие тесты обмана (Deceive) — за столом"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Воин_Ноты — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.voinNoty.adoringCrowds": {
    label: "Фанаты стягиваются к нему из-за славы мечника и его выступлений. Может использовать A вместо F и Trade(Dancer) вместо Command для своих Минь…",
    source: "Adoring Crowds / Обожание Толпы", reader: "ЧАСТИЧНО: module/rules/minion-loyalty.mjs::adoringCrowdsEligible → module/combat/minion-loyalty-test.mjs::rollLoyaltyTest (повод «Обожание Толпы»: Реакция Миньона-Человека, Успех — +1 Очко Бесчестия Хозяину). A вместо F, Trade(Dancer) вместо Command, бесплатные Sycophant и Trade(Musician) — apps/minion-creator.mjs::createMinionActor (rules/minion-build.mjs::adoringCrowdsFreebies); A вместо F для Миньонов-Людей — rules/minion-build.mjs::masterGroupChar (Лояльность, максимум, требование Таланта)"
  },
  "trait.elitnyeArhetipy.voinNoty.danceOfPain": {
    label: "Элегантными выверенными ударами изматывает противника, обрывая его жизнь только когда вдоволь наиграется. Раз в Ход,",
    source: "Dance of Pain / Танец Боли", reader: "ПРАВИЛО СТОЛА до задачи Sahara 20-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.elitnyeArhetipy.voinNoty.musicOfBattle": {
    label: "РЕАЛИЗОВАН ТОЛЬКО ОДИН ПУНКТ ИЗ МНОГИХ (wdbc-1rno.2): «если получает попадание, от которого не может Уклоняться (незримое...), может потратить Очко Бесчестия, чтобы Уклониться как обычно» — реализована ТОЛЬКО ветка «незримое» (кнопка в карточке атаки, unseenLocked-гейт); «врасплох»/«после Финта»/«от блокирующего Таланта» не гейтятся никак — в системе нет отдельных проверяемых флагов для них (решение 16.09.2026). Остальной текст черты (бонус Успехов от музыки, +1 Реакция на Уклонение, половинение остатка, Парирование=Уклонение для Талантов, Trade(Dancer) вместо BS/WS) — НЕ реализован вовсе, вне объёма этого прохода.",
    source: "Music of Battle / Музыка Битвы",
    reader: "module/rules/unseen-talents.mjs (hasMusicOfBattle), module/combat/attack.mjs (musicOfBattleBypassAvailable), module/combat/attack-card.mjs (кнопка wh-unseen-bypass-btn), module/combat/unseen-attack.mjs (_performUnseenBypass, persistent:false)"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Ворон — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.voron.bladesOfFate": {
    label: "Оккультные практики Воронов позволяют полнее использовать вихри судьбы вокруг чемпионов в дуэли.",
    source: "Blades of Fate / Клинки Судьбы", reader: "пул bladesOfFate (combat/raven.mjs); только рукопашные приёмы и атаки — module/rules/resource-pools.mjs::poolAllowsTest; +1d5 за переброс приёма — стол"
  },
  "trait.elitnyeArhetipy.voron.falseBlade": {
    label: "Вплетает мастерство обмана в движения своего оружия. Может проводить все свои встречные тесты WS (как в атаке,",
    source: "False Blade / Ложный Клинок", reader: "ПРАВИЛО СТОЛА до задачи Sahara 20-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.elitnyeArhetipy.voron.stancesOfDeceit": {
    label: "Принимая определённые стойки, формирует работающий мистический узор из фрагментов, вживлённых под кожу и выгравированных на костях.",
    source: "Stances of Deceit / Стойки Обмана", reader: "ПРАВИЛО СТОЛА до задачи Sahara 20-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Гемункул — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.gemunkul.haemonculiCoven": {
    label: "Доступ к Лаборатории Гемункула (стационарный предмет R5): +80 на все тесты Medicae, Scholastic Lore (Chymistry) и Trade (Chymist),",
    source: "Haemonculi Coven / Ковен Гемункулов", reader: "ПРАВИЛО СТОЛА до задачи Sahara 20-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.elitnyeArhetipy.gemunkul.idealOfScience": {
    label: "Получает неизлечимое ментальное расстройство «Перфекционизм» Тяжести −2; Тяжесть не может опуститься ниже −2.",
    source: "Ideal of Science / Идеал Науки", reader: "ПРАВИЛО СТОЛА, механики нет (решение владельца 14.11.2026): кнопка-памятка kind:script на Черте пишет её текст в чат; применяет и считает ГМ"
  },
  "trait.elitnyeArhetipy.gemunkul.lordOfLords": {
    label: "При взятии архетипа может отказаться от любых Hatred, Enemy и Peer, связанных с жителями Комморага и их организациями (с одобрения ГМа).",
    source: "Lord of Lords / Владыка Владык", reader: "ПРАВИЛО СТОЛА, механики нет (решение владельца 14.11.2026): кнопка-памятка kind:script на Черте пишет её текст в чат; применяет и считает ГМ"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Герольд — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.gerold.delegate": {
    label: "Представляет интересы всей верхушки банды и говорит от её имени. Если геральдика на его броне отображает личную символику одного из членов б…",
    source: "Delegate / Делегат", reader: "module/combat/gerold-talents.mjs::useDelegate (кнопка Черты, Peer +10)"
  },
  "trait.elitnyeArhetipy.gerold.livingBanner": {
    label: "Воплощение банды. В свой Ход может потратить Очко Бесчестия, чтобы пройти тест Command(F)+10 или Charm(F)+10 и восстановить одно ранее потраче…",
    source: "Living Banner / Живой Стяг", reader: "module/combat/living-banner.mjs::useLivingBanner — кнопка Черты: Очко Бесчестия, Command/Charm (F)+10, +1 Очко соратникам, что видят или слышат Герольда (rules/perception.mjs: зрение со стенами/светом/дымом, голос 30 м сквозь стены, не глушащие звук; ГМ-реле livingBannerBoon). Геральдика — вручную"
  },
  "trait.elitnyeArhetipy.gerold.noblesseOblige": {
    label: "Высокое доверие налагает большую ответственность — его провалы навлекают позор на всю банду.",
    source: "Noblesse Oblige / Благородство Обязывает", reader: "module/combat/gerold-talents.mjs::noblesseObligeSlip (скрипт по Крит. Провалу); потеря преимуществ Архетипа после Страха/Подавления — вручную"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Гладиатор — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.gladiator.bloodyPerformance": {
    label: "Гладиатор в равной мере артист и воин; его движения в бою завораживают аудиторию симфонией кровопролития.",
    source: "Bloody Performance / Кровавое Представление", reader: "РЕАЛИЗОВАНО (Sahara 11-dbc-114): механика — записи Конструктора на Черте в паке и их читатели; что сделано и что остаётся вручную — в notes Черты"
  },
  "trait.elitnyeArhetipy.gladiator.momentum": {
    label: "Удача сопутствует смелым, и опытный гладиатор извлекает максимум из даже мельчайшей победы. Каждый раз,",
    source: "Momentum / Момент", reader: "запись Конструктора в паке Черты: capability pool.momentum → module/combat/momentum.mjs (очки: damage.mjs, attack.mjs, defense.mjs; сброс — hooks.mjs deleteCombat), правило +5 за очко — library/core.mjs gladiator.momentum (переменная momentum, mech-formula.mjs); траты — кнопки kind:script (spendMomentum). Не смоделировано: автоприменение +3 Успеха и обращения неудачи к самому броску"
  },
  "trait.elitnyeArhetipy.gladiator.morituri": {
    label: "Тренировка Гладиаторов позволяет выдерживать невероятные ранения. При получении непоглощённого урона в часть тела с AP 2 или меньше от носим…",
    source: "Morituri / Идущие на Смерть", reader: "запись Конструктора в паке Черты: capability damage.morituri → module/rules/morituri.mjs morituriDamage — module/combat/damage.mjs (после поглощения); траты Момента — module/combat/momentum.mjs::spendMomentum"
  },
  "trait.elitnyeArhetipy.gladiator.redSands": {
    label: "Умелый гладиатор проливает кровь противника, но знает, что его жизнь принадлежит аудитории, а не ему.",
    source: "Red Sands / Красные Пески", reader: "кнопка kind:script на Черте → module/combat/momentum.mjs spendMomentum/performRedSands (Беспомощность цели T, чужой — gm-relay redSands)"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Дикий_Псайкер — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.dikiyPsayker.brokenChains": {
    label: "Аркано-механическая разгрузка вживлена в спину, затылок и руки, интегрирована в нервную систему. Даёт +3 бPR и Трейты Hoverer (W.",
    source: "Broken Chains / Порванные Цепи", reader: "записи Конструктора в паке Черты: kind:trait выдаёт Hoverer (W.b) и Unnatural Willpower (+2), capability weaponPropertyImmunity.haywire; +3 бPR — module/rules/wild-psyker-talents.mjs::brokenChainsPrBonus (module/rules/character/final-pools.mjs, поверх Таланта Psy Rating); запрет жёсткой и силовой брони — ::brokenChainsArmourBan (module/sheets/tabs/gear.mjs::equipItem). Вручную: изоляция от воды и грязи"
  },
  "trait.elitnyeArhetipy.dikiyPsayker.chainRejection": {
    label: "Порванные Цепи медленно высасывают жизнь. Каждую неделю получает 1 урона в S и T, который нельзя восстановить отдыхом и медитацией;",
    source: "Chain Rejection / Отторжение Цепей", reader: "РЕАЛИЗОВАНО (21.11.2026): module/combat/wild-psyker.mjs::chainRejectionClock (combat/condition-clock.mjs)"
  },
  "trait.elitnyeArhetipy.dikiyPsayker.shieldOfChains": {
    label: "Защищён мощным психическим щитом из Порванных Цепей. Полученное попадание наносится по Щиту (бPR×3 Ран, бPR AP, поглощает через W.",
    source: "Shield of Chains / Щит Цепей", reader: "РЕАЛИЗОВАНО (21.11.2026): пул chainShield (запись Конструктора) + module/combat/wild-psyker.mjs::chainShieldIntercept (combat/damage.mjs), processWildPsykerTurnStart"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Длань_Архонта — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.dlanArhonta.equalizeTheOdds": {
    label: "Отряд Длани Архонта обычно состоит из 8 участников, один из которых лидер. Если отряд превосходят численно,",
    source: "Equalize The Odds / Уравнивание Шансов", reader: "ЖДЁТ ПОДСИСТЕМУ: отдельная задача Sahara task-c2d9 (Doom Crusade); Черта пока ведётся ГМ вручную"
  },
  "trait.elitnyeArhetipy.dlanArhonta.establishedRole": {
    label: "При взятии архетипа может взять один из его талантов бесплатно, если в отряде эта роль не занята.",
    source: "Established Role / Установленная Роль", reader: "ЖДЁТ ПОДСИСТЕМУ: отдельная задача Sahara task-c2d9 (Doom Crusade); Черта пока ведётся ГМ вручную"
  },
  "trait.elitnyeArhetipy.dlanArhonta.fear1": {
    label: "Рейтинг Страха 1.",
    source: "Fear (1) / Страх", reader: "эффект Черты system.effects.fearRating = 1 (сводится в рейтинг Страха актора) и ActiveEffect на самой Черте — module/rules/character.mjs, combat/fear.mjs; включается по имени/эффекту, не по ключу Конструктора"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Житель_Бездны — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.zhitelBezdny.daemonic4": {
    label: "+4 к рейтингу Daemonic.",
    source: "Daemonic (+4) / Демонический", reader: "ActiveEffect на самой Черте: system.characteristics.t.bonusFx +4 (Бонус Стойкости, как Unnatural T) — module/rules/character.mjs; включается эффектом предмета, не ключом Конструктора. Остальные эффекты Daemonic — вручную"
  },
  "trait.elitnyeArhetipy.zhitelBezdny.theConductorOfDarkEnergy": {
    label: "Получает дополнительные атаки: Doomshock (Губительный Шок), Doomstorm (Губительный Шторм), Doomwave (Губительная Волна).",
    source: "The Conductor of Dark Energy / Проводник Тёмной Энергии", reader: "ПРАВИЛО СТОЛА до задачи Sahara 11-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Иерарх — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.ierarh.hisWill": {
    label: "Получает Hatred (Мятежники, враждебные банды Комморага, враждебные геллионы), кроме лояльных Архонту или полезных персонажу.",
    source: "His Will / Его Воля", reader: "ПРАВИЛО СТОЛА, механики нет (решение владельца 14.11.2026): кнопка-памятка kind:script на Черте пишет её текст в чат; применяет и считает ГМ"
  },
  "trait.elitnyeArhetipy.ierarh.invisibleThreads": {
    label: "Может пробрасывать Inquiry, Command, Charm, Commerce, Deceive и Scrutiny через Common Lore (Intrigue)(F/I). Может проходить Intimidate,",
    source: "Invisible Threads / Невидимые Нити", reader: "ПРАВИЛО СТОЛА, механики нет (решение владельца 14.11.2026): кнопка-памятка kind:script на Черте пишет её текст в чат; применяет и считает ГМ"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Иерофант — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.ierofant.grandAgitator": {
    label: "Речи зажигают пламя праведной ярости и рвения к битве. Выступая перед толпой, может пройти комбинированный тест Charm+0 и Scholastic Lore(Im…",
    source: "Grand Agitator / Великий Агитатор", reader: "module/combat/hierophant.mjs useGrandAgitator (кнопка Черты); метка agitatorHorde — rules/hierophant-talents.mjs"
  },
  "trait.elitnyeArhetipy.ierofant.masterOfMasses": {
    label: "Глубокое понимание души толпы позволяет управлять ордами умело и точно, как опытный офицер дисциплинированными солдатами.",
    source: "Master of Masses / Владыка Масс", reader: "module/rules/command-substitution.mjs (Charm вместо Command для Орды), module/combat/horde-psych.mjs (Храбрость — психоурон вдвое; massesAttackBoost — Магнитуда в атаках и уроне)"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Избиратель_Плоти — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.izbiratelPloti.daemonic2": {
    label: "+2 к рейтингу Daemonic.",
    source: "Daemonic (+2) / Демонический", reader: "ActiveEffect на самой Черте: system.characteristics.t.bonusFx +2 (Бонус Стойкости, как Unnatural T) — module/rules/character.mjs; включается эффектом предмета, не ключом Конструктора. Остальные эффекты Daemonic — вручную"
  },
  "trait.elitnyeArhetipy.izbiratelPloti.darkSurgery": {
    label: "Работает только с R уроном. При успешном попадании (после щитов) может тестом Medicae(I)−10 добавить успехи к наносимому урону.",
    source: "Dark Surgery / Тёмная Хирургия", reader: "ПРАВИЛО СТОЛА до задачи Sahara 11-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.elitnyeArhetipy.izbiratelPloti.theRitualOfTheLimbs": {
    label: "Каждый 21 день должен собрать 5 конечностей качества Good.Q — 2 руки, 2 ноги и 1 голову. Конечности должны быть добыты в бою,",
    source: "The Ritual of the Limbs / Ритуал Конечностей", reader: "ПРАВИЛО СТОЛА, механики нет (решение владельца 14.11.2026): кнопка-памятка kind:script на Черте пишет её текст в чат; применяет и считает ГМ"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Инзорцист — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.inzortsist.insorcism": {
    label: "Извлекая запечатанное имя, призывает демона в Материум, используя собственную душу как якорь.",
    source: "Insorcism / Инзорцизм", reader: "РЕАЛИЗОВАНО (21.11.2026): module/combat/insorcist.mjs::useInsorcism (призыв по печати Миньоном, урон Inf.b, запрет после изгнания); combat/insorcist-warp.mjs — Нестабильность рядом с Инзорцистом и учёт изгнания"
  },
  "trait.elitnyeArhetipy.inzortsist.markOfSubjugator": {
    label: "Душа отмечена связью с демонами. Демоны автоматически распознают его как поработителя своего рода при первом взгляде и получают Талант Hatre…",
    source: "Mark of Subjugator / Метка Поработителя", reader: "РЕАЛИЗОВАНО (21.11.2026): rules/predicates.mjs::hatredTargetsOf (демоны → признак subjugator, rules/talent-targets.mjs) + combat/insorcist.mjs::useMarkOfSubjugator (порог Пси-Чутья)"
  },
  "trait.elitnyeArhetipy.inzortsist.nameSeal": {
    label: "Способен запечатать Истинное Имя демона в собственном разуме. Зная Истинное Имя, в присутствии демона (не более W м) может провести ритуал З…",
    source: "Name Seal / Печать Имени", reader: "РЕАЛИЗОВАНО (21.11.2026): module/combat/insorcist.mjs::useNameSeal / processInsorcistTurnStart (ритуал, печать, эффект T −Inf.b)"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Инкуб — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.inkub.mercenaryOfTheMatter": {
    label: "Не отдаётся желанию пытать жертв, убивая их быстрыми ударами. В первом раунде имеет бесплатное Полное Движение,",
    source: "Mercenary of the Matter / Наёмник Дела", reader: "РЕАЛИЗОВАНО ЧАСТИЧНО (27.10.2026, Sahara task-bbe1, только Движение): бесплатное Полное Движение в 1-м Раунде, раз за бой; остальные эффекты Черты НЕ смоделированы. module/rules/talent-moves.mjs (таблица: Движение, дистанция, цена, частота) → module/combat/talent-move.mjs::declareTalentMove, ::showTalentMoveDialog — пункт «Движение по Таланту» в меню Движения (module/combat/movement-actions.mjs::movementMenuItems); бюджет пути — module/rules/movement-path.mjs::grantMoveAllowance"
  },
  "trait.elitnyeArhetipy.inkub.mercenaryOfTheWord": {
    label: "Лишается всех Hatred и не имеет штрафов на общение с кем-либо, пока этот кто-то может быть потенциальным нанимателем.",
    source: "Mercenary of the Word / Наёмник Слова", reader: "ПРАВИЛО СТОЛА, механики нет (решение владельца 14.11.2026): кнопка-памятка kind:script на Черте пишет её текст в чат; применяет и считает ГМ"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Кенетаи — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.kenetai.occultBlade": {
    label: "Способны формировать сложные психосилы на кромке клинка. Раз в Раунд после успешной рукопашной атаки Психосиловым оружием может за свободное…",
    source: "Occult Blade / Оккультный Клинок", reader: "РЕАЛИЗОВАНО (21.11.2026): module/combat/kenetai.mjs::injectOccultBladeButtons/useOccultBlade (кнопка на карточке попадания), окно манифестации — opts.freeAction/occultBlade (psyker-elite-hooks.mjs::eliteManifestGate/eliteShotShape), запрет с Выжиганием Души — kenetaiSoulBurnGate"
  },
  "trait.elitnyeArhetipy.kenetai.sharedConsciousness": {
    label: "В бою Кенетаи и соратники действуют как единый организм. Потратив 5 минут на ритуал, может телепатически соединить свой разум с разумами до…",
    source: "Shared Consciousness / Общее Сознание", reader: "module/combat/kenetai.mjs::useSharedConsciousness (связь, общая Инициатива), бонус WS — rules/kenetai-talents.mjs::sharedConsciousnessRules; обзор/парирование за союзника — стол"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Когитор — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.kogitor.dreamChaser": {
    label: "Получает неизлечимое ментальное расстройство «Психопатия» на Тяжести −1 (не может опуститься ниже −1);",
    source: "Dream Chaser / Гоняющийся за Мечтой", reader: "ЧАСТИЧНО (19.11.2026): kind:script scriptOnGrant на Черте — sheets/tabs/disorders.mjs::grantStartingDisorder кладёт неизлечимое расстройство с нижним пределом Тяжести; rules/pact-disorder.mjs + хук createItem (hooks.mjs) поднимают предел на 1 за Стадию Пакта. Остальной текст Черты — памятка в чат, ведёт ГМ"
  },
  "trait.elitnyeArhetipy.kogitor.heartOfStone": {
    label: "При заключении Пакта сердце Когитора трансмутирует из плоти в техномагический конструкт, в который заключается его душа,",
    source: "Heart of Stone / Каменное Сердце", reader: "damageImmunity.warpWeapon (combat/damage.mjs warpSoak, кроме попаданий в сердце); possession.immune; module/rules/pact-traits.mjs heartOfStoneGuards (hooks.mjs _executeSoulBurn), heartOfStoneKnown (sheets/attack-dialog.mjs); module/combat/pact-traits.mjs heartOfStoneInsight. Криты головы — ГМ"
  },
  "trait.elitnyeArhetipy.kogitor.infernalInspiration": {
    label: "Разум освобождён от многих ограничений смертного тела и способен на сверхъестественную концентрацию.",
    source: "Infernal Inspiration / Инфернальное Вдохновение", reader: "РЕАЛИЗОВАНО (Sahara 22-dbc-114): механика — записи Конструктора на Черте в паке и их читатели; что сделано и что остаётся вручную — в notes Черты"
  },
  "trait.elitnyeArhetipy.kogitor.pactProtection": {
    label: "Трейт From Beyond вызван связью его души с демоническим патроном, и (по крайней мере изначально) его разум не сильно отличается от человечес…",
    source: "Pact Protection / Защита Пакта (Когитор)", reader: "module/hooks.mjs гейт Теста Сопротивления → rules/pact-traits.mjs pactProtectionNote (карточка для Телепатии по носителю)"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Когнитэ — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.kognite.hypnoProgramming": {
    label: "Владеют невероятно эффективными техниками гипноза. Получают уникальный Навык Гипно-Программирование(W)+0 и могут развивать его как обычный Н…",
    source: "Hypno-Programming / Гипно-Программирование", reader: "module/combat/cognitae.mjs useHypnoProgramming (встречный тест, Каталептический Узел −30, копилка 10×W.b) / setHypnoAdvance"
  },
  "trait.elitnyeArhetipy.kognite.veilOfLies": {
    label: "Гипноиндоктринация превращает разум в многослойный лабиринт из сконструированных личностей, в сердце которого скрыто ядро настоящих мыслей.",
    source: "Veil of Lies / Вуаль Лжи", reader: "РЕАЛИЗОВАНО (19.11.2026, 21.11.2026): записи Конструктора testMod modValueMode autoSuccess — область psychicMind (галочка в окне теста Воли против психосилы, sheets/actor-sheet.mjs::autoSuccessChecked) и interrogation (apps/torture.mjs засчитывает сам). Прокси-личность (Sahara 581-7bb9): кнопка на карточке пытки (apps/torture.mjs::veilProxyButtonHtml → hooks.mjs .wh-veil-proxy-btn) и кнопка «▶ Запустить» Черты — combat/cognitae.mjs::useVeilOfLiesProxy, тест Deceive(I)+0 против Успехов атакующего (rules/cognitae-talents.mjs::veilProxyAccepted)"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Коготь_Варпа — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.kogotVarpa.veilRender": {
    label: "Потратив Очко Бесчестия и полудействие, может разорвать когтями реальность и нырнуть в Варп по ту сторону.",
    source: "Veil Render / Разрыватель Завесы", reader: "module/combat/warp-talon-talents.mjs::useVeilRender (активация до конца боя/сцены = в Варпе; запись trait Unnatural Senses «Когда включено»)"
  },
  "trait.elitnyeArhetipy.kogotVarpa.vorpalClaws": {
    label: "Руки и ноги искажаются в длинные когти, потрескивающие энергией Варпа. Считаются Когтями с профилем: Когти.P, Rng 1, Dmg 1d10+4 R, Pen 7,",
    source: "Vorpal Claws / Стрижающие Когти", reader: "module/apps/mechanics.mjs (kind:\"integralAttack\" → buildIntegralAttackData, X из рейтинга — module/rules/integral-rating.mjs, wdbc-o368c)"
  },
  "trait.elitnyeArhetipy.kogotVarpa.warpTalonSuit": {
    label: "Броня и прыжковый ранец сливаются с телом. Не способен снимать броню и прыжковый ранец,",
    source: "Warp Talon Suit / Доспех Когтя Варпа", reader: "записи Конструктора: weaponPropertyImmunity.haywire, armor.apVsWarpFull; AP против Горения — module/combat/condition-ticks.mjs::warpforgedBurningAp"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Колдун_Рубрики — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.koldunRubriki.golemMaster": {
    label: "Имеет 8 душ големов, привязанных к его душе. Может потратить одну (комплект силовой брони, Л. Болтер или любое оружие, слот Миньона),",
    source: "Golem Master / Повелитель Големов", reader: "см. ability.golemMaster (Sahara 1-54b9)"
  },
  "trait.elitnyeArhetipy.koldunRubriki.rubricOfAhriman": {
    label: "Пережил великий ритуал Аримана, не обратившись в прах. Получает Трейт Unnatural Willpower (+2), но эти +2 не увеличивают максимальный PR.",
    source: "Rubric of Ahriman / Рубрика Аримана", reader: "см. ability.rubricOfAhriman (Sahara 1-54b9)"
  },
  "trait.elitnyeArhetipy.koldunRubriki.shieldOfRubric": {
    label: "Рубрика одарила персонажа мистической защитой, отражающей вражеские болты и клинки. Даёт не перегружающий чародейский щит-купол с рейтингом…",
    source: "Shield of Rubric / Щит Рубрики", reader: "см. ability.shieldOfRubric (Sahara 1-54b9)"
  },
  "trait.elitnyeArhetipy.koldunRubriki.rubricae": {
    label: "Голем Рубрики не может говорить, совершать Бег и не получает Порчу; при Ранах ниже 0 рассыпается грудой пустых доспехов.",
    source: "Rubricae / Рубрикант", reader: "ЧАСТИЧНО (21.11.2026, Sahara 12-dbc-114-0075): возможности corruption.immune, movement.noRun, death.crumbleBelowZero (module/rules/rubricae.mjs; читатели — warhammer-dbc.mjs preUpdateActor, combat/movement-actions.mjs::declareRun, combat/damage.mjs). «Не может говорить» — механики речи нет, текст Черты"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Король_Червей — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.korolChervey.handOfPlenty": {
    label: "Избран вести свой народ и обеспечивать всем необходимым. Расширяя рой паразитов, может создавать еду, питьё,",
    source: "Hand of Plenty / Рука Изобилия", reader: "module/combat/worm-king.mjs useHandOfPlenty (Cor.b×100)"
  },
  "trait.elitnyeArhetipy.korolChervey.verminousConduit": {
    label: "Благословенные Нурглом черви в плоти служат проводником мистической силы. Получает +1 к эPR психосил Нургла и Биомантии.",
    source: "Verminous Conduit / Паразитический Проводник", reader: "module/rules/psyker.mjs — disciplineEprBonus (DISCIPLINE_EPR_SOURCES): +1 эPR силам дисциплин nurgle и biomancy; применяют sheets/tabs/psychic.mjs::executePsychotest и окно манифестации (wirePsyManifestPreview)"
  },
  "trait.elitnyeArhetipy.korolChervey.wormMaster": {
    label: "В бою может мистически размножать рои паразитов, формируя аморфные боевые конструкты.",
    source: "Worm Master / Повелитель Червей", reader: "module/combat/worm-master.mjs::useWormMaster — кнопка Черты: предел Cor.b, полное действие, W−10, Рой из Бестиария с +10 Ран за Успех сверх первого; wormUpkeepTurnStart/wormUpkeep — карточка начала Хода «полудействие / 1d5 R / рассеять» (hooks.mjs updateCombat, .wh-worm-upkeep-btn), dismissWormSwarms"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Кузнец_Крови — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.kuznetsKrovi.ringOfBlood": {
    label: "Победив демона в ритуальном поединке, может поработить его. Перед призывом демона может заключить себя и его в ритуальный круг,",
    source: "Ring of Blood / Кольцо Крови", reader: "module/combat/blood-smith-talents.mjs::useRingOfBlood, rules/blood-smith-talents.mjs::ringOfBloodWeaponUpdate/enslavedList/isEnslavedBy (apps/demonic-dominion.mjs)"
  },
  "trait.elitnyeArhetipy.kuznetsKrovi.valourousAccord": {
    label: "Связан жёстким кодексом чести — полагаться только на собственные силы. Если использует психосилы, психосиловое оружие,",
    source: "Valourous Accord / Соглашение Доблести", reader: "module/combat/valourous-accord.mjs::checkValourViolation (psyker-elite-hooks, ritual-cast, attack, updateItem) → rules/archetype-suppression.mjs → apps/mechanics.mjs::syncArchetypeSuppression; кнопка useValourousAccord"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Лакрималлус — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.lakrimallus.cyberembrace": {
    label: "За минуту работы может встроить в беспомощного или не сопротивляющегося человека рудиментарные кибернетические импланты (авто-фабрикаторы ег…",
    source: "Cyberembrace / Киберобъятья", reader: "ЧАСТИЧНО (19.11.2026): записи Конструктора на Черте — minion.ignoreInfamy.machine; остальное пишет в чат кнопка-памятка, считает ГМ"
  },
  "trait.elitnyeArhetipy.lakrimallus.toilseer": {
    label: "Может использовать Миньонов-сервиторов и тех-траллов как ассистентов в тестах Крафта даже без нужных Навыков (Орды считаются как 1 ассистент…",
    source: "Toilseer / Трудовидец", reader: "combat/lacrimallus.mjs::useToilseerCrew (ассистенты и бригады Крафта, вписывает в проект Мастерской)"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Ламия — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.lamiya.blessingOfShaimesh": {
    label: "Перед боем может усилить оружие до I.b персонажей (для себя бесплатно), дав ему Crippling (+2), Felling (4/+2), Toxic (+2).",
    source: "Blessing of Shaimesh / Благословение Шаимеша", reader: "ПРАВИЛО СТОЛА до задачи Sahara 20-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.elitnyeArhetipy.lamiya.shaimeshDisciple": {
    label: "Снижает редкость всех ядов на 1 в расчёте крафта. Заканчивая крафт яда, может тестом Trade (Chymist)(I)+10 поднять его качество на 1.",
    source: "Shaimesh Disciple / Ученица Шаимеш", reader: "ПРАВИЛО СТОЛА, механики нет (решение владельца 14.11.2026): кнопка-памятка kind:script на Черте пишет её текст в чат; применяет и считает ГМ"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Лорд_Дискордант — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.lordDiskordant.corruptedNoosphere": {
    label: "Подключив импланты к эфирным излучателям Сталкера, наполняет Ноосферу вокруг порченым кодом. В ауре радиусом I.",
    source: "Corrupted Noosphere / Порченная Ноосфера", reader: "module/combat/lord-discordant.mjs::corruptedNoosphereLord/corruptedNoosphereDrain → sheets/tabs/tech.mjs (цена активации ×2, Процессы +2 ⚙, Когниция Лорду при 0)"
  },
  "trait.elitnyeArhetipy.lordDiskordant.daemonicUplink": {
    label: "Тесная связь души и разума с демоническими машинами позволяет оптимизировать их рутины. Когда в пределах I.",
    source: "Daemonic Uplink / Демоническое Подключение", reader: "module/combat/lord-discordant.mjs::useDaemonicUplink (кнопка: 2 Когниции, Характеристика Лорда для теста машины-цели в радиусе I.b)"
  },
  "trait.elitnyeArhetipy.lordDiskordant.machineSpiritThief": {
    label: "Техно-арканные накопители в скакуне поглощают психические эхо разрушенных духов машин.",
    source: "Machine Spirit Thief / Вор Духов Машины", reader: "module/combat/lord-discordant.mjs::useMachineSpiritThief/rollScrapcode (кнопка верхом: духи, луч 2d5, Haywire(3), скрапкод)"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Малагра — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.malagra.astralConverter": {
    label: "Реактор в сердце черпает силу из крохотной звезды, заключённой техниками Тёмной Эры Технологий.",
    source: "Astral Converter / Астральный Конвертер", reader: "rules/character/final-pools.mjs (база Катушки ≥10 ← malagra-talents.mjs::astralConverterBase), combat/malagra.mjs::processMalagraTurnStart (+1 заряд)"
  },
  "trait.elitnyeArhetipy.malagra.digitalGhost": {
    label: "Ноосферные протоколы способны проскользнуть мимо внимания самого бдительного наблюдателя, не оставляя следов.",
    source: "Digital Ghost / Цифровой Призрак", reader: "combat/malagra.mjs::useDigitalGhost (Stealth(P)+0 — combat/mech1-rolls.mjs); combat/nooscan-detect.mjs::rollDigitalGhostForMiracle — сам бросается при активации Техночуда, Успехи вычитаются у засекающего (nooscanResolve)"
  },
  "trait.elitnyeArhetipy.malagra.malagraCortex": {
    label: "Кортикальные импланты экранированы гексаграмматическими кодами и защищают разум от вторжения чужой воли.",
    source: "Malagra Cortex / Кортекс Малагры", reader: "packs-src Malagra Cortex: testMod modValueMode:\"successMul\" (области all ×3 — галочка «против Ноотеургии/Аниматеургии», psychicMind ×2) → rules/item-rules.mjs → resolve-test.mjs → roll-mods.mjs::successMulChecked → rules/kind-outcome.mjs (Успехи ×N до сравнения встречного)"
  },
  "trait.elitnyeArhetipy.malagra.paragonCoil": {
    label: "Комплекс электромагнитных имплантов окутывает его мантией магнитного поля и нимбом сияния. Оснащён Люминен Конденсаторами, Маглев Спиралями,",
    source: "Paragon Coil / Совершенная Катушка", reader: "packs-src Paragon Coil: 4 equipment Best.Q; combat/malagra.mjs::useParagonCoil → rules/malagra-talents.mjs::paragonIntBonus в sheets/tabs/tech.mjs::activateTechMiracle"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Мастер_Казней — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.masterKazney.execution": {
    label: "Вооружённый двуручным рукопашным оружием в двуручном хвате, совершая им атаку по достойной трофея цели: если не убил её этой атакой,",
    source: "Execution / Казнь", reader: "РЕАЛИЗОВАНО (30.10.2026, Sahara fear-2): module/rules/execution.mjs (носитель, число доп. атак по Inf: 30–59 — 2, 60–79 — 3, 80+ — 4, двуручное оружие в двуручном хвате, серия Раунда) — module/combat/execution.mjs: кнопка «Казнь: ещё атака» на карточке рукопашной атаки (module/combat/attack.mjs → module/combat/attack-card.mjs), клик (module/hooks.mjs, .wh-execution-btn): ГМ решает «достойна ли цель» (module/combat/trophy-kill.mjs::trophyWorthyDecision, Inf правится — аналог для не-Хаоситов), окно атаки той же Базой и Обычной Атакой за свободное действие (techniqueOpts.executionFollow: module/rules/melee-talents.mjs::freeMeleeFlags/freeAttackLockProblem), цель выцеливается сама; серия (флаг executionSeries) пишется на «Бросок!» окна (module/sheets/attack/dialog.mjs, payOnRoll.execution), раз в Раунд и по одной цели. «Не убил» = у цели не констатирована смерть. Только в бою. Inf ниже 30 — одна доп. атака (книга: «еще одну атаку», таблица лишь поднимает потолок)"
  },
  "trait.elitnyeArhetipy.masterKazney.hunterSight": {
    label: "Трейт Unnatural Senses отображает способность видеть души жертв. Автоматически распознаёт души существ, достойных трофея,",
    source: "Hunter Sight / Взор Охотника", reader: "см. ability.hunterSight (Sahara 1-54b9)"
  },
  "trait.elitnyeArhetipy.masterKazney.mistwalker": {
    label: "Раз в Раунд за свободное действие может разбиться на облако тумана и собраться обратно, телепортируясь на P.",
    source: "Mistwalker / Туманоходец", reader: "см. ability.mistwalker (Sahara 1-54b9)"
  },
  "trait.elitnyeArhetipy.masterKazney.singleMindedHunter": {
    label: "Ритуалы перманентно изменяют разум. Получает ментальное расстройство «Психопатия» на Тяжести 0, и его Тяжесть не может опуститься ниже 0.",
    source: "Single-Minded Hunter / Целеустремлённый Охотник", reader: "см. ability.singleMindedHunter (Sahara 1-54b9)"
  },
  "trait.elitnyeArhetipy.masterKazney.trophyTaker": {
    label: "Убив вражеского офицера, чемпиона или чудовище (по усмотрению ГМа), получает 1 очко Трофеев (макс. P.b).",
    source: "Trophy Taker / Собиратель Трофеев", reader: "РЕАЛИЗОВАНО ЧАСТИЧНО (27.10.2026, Sahara task-bbe1): +1 Очко Трофеев за убитого офицера/чемпиона/чудовище — карточка с кнопкой «Трофей» после констатации смерти (module/sheets/tabs/body.mjs::setDeceased → module/combat/trophy-kill.mjs::offerTrophyAfterKill), решение ГМа; пул system.trophyPoints (module/rules/trophy-points.mjs, максимум P.b, ячейка «Трофеи» в шапке листа). Траты как Очков Бесчестия (Sahara task-0b3a): окно «Чем заплатить?» при Перебросе/+10/Успехе из меню карточки теста выслеживания/преследования/боя — module/rules/trophy-points.mjs::trophyInfamyOption, module/apps/infamy-points.mjs::spendFromInfamyPool(test); офицер/чемпион/чудовище ли цель — решение стола"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Медуза — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.meduza.deadlyNaturalWeapon2Tentacles7Bite": {
    label: "Естественное оружие медузы.",
    source: "Deadly Natural Weapon (2, Tentacles; 7, Bite) / Deadly Natural Weapon (2, Щупальца; 7, Укус)", reader: "module/apps/mechanics.mjs (kind:\"integralAttack\" → buildIntegralAttackData, X из рейтинга — module/rules/integral-rating.mjs, wdbc-o368c)"
  },
  "trait.elitnyeArhetipy.meduza.empath": {
    label: "Медуза получает дополнительные профили атак, совершаемые через тест W: Eyeburst (Глазная Вспышка), Empathy (Эмпатия), Coma (Кома),",
    source: "Empath / Эмпат", reader: "РЕАЛИЗОВАНО (21.11.2026): записи Конструктора kind:equipment выдают пять атак медузы; rules/medusa-talents.mjs::empathAttackPreset → sheets/attack-dialog.mjs (W, бонус урона +бPR)"
  },
  "trait.elitnyeArhetipy.meduza.fromBeyond": {
    label: "Чуждое сознание: сопротивление воздействиям на разум.",
    source: "From Beyond / Извне", reader: "РЕАЛИЗОВАНО (19.11.2026): записи Конструктора на Черте — fear.immune, suppression.immune, panic.immune, psychic.mindImmune (как общая From Beyond)"
  },
  "trait.elitnyeArhetipy.meduza.fromBeyond2": {
    label: "Чуждое сознание: сопротивление воздействиям на разум.",
    source: "From Beyond / Извне", reader: "РЕАЛИЗОВАНО (19.11.2026): записи Конструктора на Черте — fear.immune, suppression.immune, panic.immune, psychic.mindImmune (как общая From Beyond)"
  },
  "trait.elitnyeArhetipy.meduza.hovererWB": {
    label: "Медуза парит, пока она без хоста.",
    source: "Hoverer (W.b) / Парящий", reader: "ПРАВИЛО СТОЛА до задачи Sahara 20-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.elitnyeArhetipy.meduza.medusae": {
    label: "Сознание персонажа объединяется с медузой. Медуза должна получать эмоции как пищу: без хотя бы одной сильной эмоции в месяц она дематериализ…",
    source: "Medusae / Медуза", reader: "ЧАСТИЧНО (21.11.2026): module/combat/medusa.mjs::useMedusae (Плод), medusaHungerClock (combat/condition-clock.mjs), пул medusaGrowth и эффект defenseMax +2 в паке Черты; обмен чувствами, бPR медузы, учёба и прочее — стол"
  },
  "trait.elitnyeArhetipy.meduza.parasite": {
    label: "Медуза существует за счёт носителя.",
    source: "Parasite / Паразит", reader: "запись Конструктора в паке Черты: capability trait.parasite — читатель module/rules/parasite-trait.mjs, module/apps/parasite-trait.mjs (см. запись trait.parasite)"
  },
  "trait.elitnyeArhetipy.meduza.warpSight": {
    label: "Видит потоки имматериума.",
    source: "Warp Sight / Варп-Зрение", reader: "ПРАВИЛО СТОЛА до задачи Sahara 20-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Мейстер — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.meyster.cultivation": {
    label: "Вирус Жизни в теле пациента собирает его страдания и боль, накапливая их для сбора Мейстером. Каждый раз,",
    source: "Cultivation / Культивация", reader: "module/combat/maester.mjs harvestFrom; hooks.mjs preUpdateActor lifeVirusLossPatch; пул cultivation (failSkills medicae, regeneration — кнопка на провале Medicae и теста T Регенерации, combat/rubric-sorcerer.mjs::rollRegeneration)"
  },
  "trait.elitnyeArhetipy.meyster.deathlessOath": {
    label: "Получает неизлечимое ментальное расстройство «Сноб» на Тяжести 0 (не может опуститься ниже 0);",
    source: "Deathless Oath / Несмертная Клятва", reader: "ЧАСТИЧНО (19.11.2026): kind:script scriptOnGrant на Черте — sheets/tabs/disorders.mjs::grantStartingDisorder кладёт неизлечимое расстройство с нижним пределом Тяжести; rules/pact-disorder.mjs + хук createItem (hooks.mjs) поднимают предел на 1 за Стадию Пакта. Остальной текст Черты — памятка в чат, ведёт ГМ"
  },
  "trait.elitnyeArhetipy.meyster.lifeVirus": {
    label: "Потратив 5 минут работы, может синтезировать дозу персонализированного вируса, укрепляющего организм цели.",
    source: "Life Virus / Вирус Жизни", reader: "module/combat/maester.mjs synthLifeVirus / injectLifeVirus / lifeVirusRounds; пул doses; rules/maester-talents.mjs::lifeVirusHolds → rules/disease-immunity.mjs, combat/healing-clock.mjs"
  },
  "trait.elitnyeArhetipy.meyster.pactProtection": {
    label: "Трейт From Beyond вызван связью его души с демоническим патроном, и (по крайней мере изначально) его разум не сильно отличается от человечес…",
    source: "Pact Protection / Защита Пакта (Мейстер)", reader: "module/hooks.mjs гейт Теста Сопротивления → rules/pact-traits.mjs pactProtectionNote (карточка для Телепатии по носителю)"
  },
  "trait.elitnyeArhetipy.meyster.savantOfLifeAndDeath": {
    label: "Имеет доступ к безграничным медицинским знаниям своего покровителя. Автоматически преуспевает во всех тестах медицинской диагностики и автом…",
    source: "Savant of Life and Death / Савант Жизни и Смерти", reader: "ЧАСТИЧНО (19.11.2026): запись Конструктора testMod modValueMode autoSuccess на skill:medicae — галочка в окне теста Медицины; игрок ставит её при диагностике"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Монарх — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.monarh.brainHarvesting": {
    label: "Не может изучать новые психосилы или повышать PR своих вассалов — только достать новый контейнер с мозгом псайкера с нужными знаниями.",
    source: "Brain Harvesting / Извлечение Мозга", reader: "combat/monarch.mjs::useBrainContainerPrep (20 Успехов) / useBrainExtract (Medicae−30, 4+ Провала)"
  },
  "trait.elitnyeArhetipy.monarh.coronaPolentia": {
    label: "Позволяет подсоединять к своему мозгу контейнеры с мозгами живых псайкеров, чтобы использовать их силы.",
    source: "Corona Polentia / Корона Полентия", reader: "packs-src Corona Polentia: resourcePool vassalAp; combat/monarch.mjs::processMonarchTurnStart / useVassalAp / useVassalSwap"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Моритат — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.moritat.chainShot": {
    label: "Перегружая силовой ранец, может выжать из пистолетов невероятную скорострельность. Силовой ранец включает интегрированный прыжковый ранец па…",
    source: "Chain Shot / Цепной Выстрел", reader: "module/combat/moritat-talents.mjs::useChainShot → combat/free-shot.mjs (вид chainShot, recordChainShot из attack.mjs), rules/moritat-talents.mjs::chainShot*; Надёжность −1 — combat/weapon-mods.mjs; остывание — sheets/attack/dialog.mjs. Flyer (10) — запись Конструктора. Вручную: сектор 45°"
  },
  "trait.elitnyeArhetipy.moritat.noLordNorServant": {
    label: "Путь Моритата — путь одиночества. Не может признавать авторитет командиров и не получает преимущества Командования.",
    source: "No Lord, Nor Servant / Ни Владыка, Ни Слуга", reader: "ЧАСТИЧНО (19.11.2026): записи Конструктора на Черте — command.cannotReceive; остальное пишет в чат кнопка-памятка, считает ГМ"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Ночной_Демон — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.nochnoyDemon.chosenOneOfDarkness": {
    label: "Все подчинённые-мандрагоры, когда персонаж уходит во тьму или фазовое состояние, могут уйти вместе с ним и перенестись в указанную им точку.",
    source: "Chosen One of Darkness / Избранник Тьмы", reader: "ЧАСТИЧНО (19.11.2026): записи Конструктора на Черте — переброс Командования (выбор игрока в окне броска); остальное пишет в чат кнопка-памятка, считает ГМ"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Облитератор — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.obliterator.fleshmetalBody": {
    label: "Не способен носить броню или использовать обычное оружие и инструменты — формирует их из собственного тела.",
    source: "Fleshmetal Body / Тело Из Плотеметалла", reader: "ЧАСТИЧНО (21.11.2026): записи Конструктора на Черте — +10 Ран, weaponPropertyImmunity.haywire; щит-купол 1-50 — module/combat/trait-shield.mjs::syncTraitShields (Sahara 576-51a6); без Бега и Прыжков, Натиск ≤ Полного Движения, запрет брони — module/rules/heavy-body.mjs (module/rules/character/movement.mjs, module/combat/movement-actions.mjs::declareRun/showJumpDialog, module/sheets/tabs/gear.mjs::equipItem). Вручную: запрет обычного оружия и инструментов, вес 2 т"
  },
  "trait.elitnyeArhetipy.obliterator.livingArsenal": {
    label: "За полное действие может ассимилировать касанием любое оружие или механизм размера, которым может пользоваться космодесантник или персонаж п…",
    source: "Living Arsenal / Живой Арсенал", reader: "module/combat/obliterator-talents.mjs::useLivingArsenal (и пара Twin-Linked); combat/attack.mjs (без Заклинивания), rules/ammo-free.mjs, rules/hands.mjs → rules/obliterator-talents.mjs"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Питати — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.pitati.runicBullet": {
    label: "Имея инструменты резчика или хотя бы нож и потратив 5 минут, может отметить одну пулю личными рунами для использования с Трейтом Рунный Выст…",
    source: "Runic Bullet / Рунная Пуля", reader: "ЖДЁТ ПОДСИСТЕМУ: отдельная задача Sahara task-c8c2 (Doom Crusade); Черта пока ведётся ГМ вручную"
  },
  "trait.elitnyeArhetipy.pitati.runicShot": {
    label: "Одиночные выстрелы рунной пулей получают +тPR Dmg и +½тPR Pen (окр.▼). Раз в Ход после успешной одиночной стрелковой атаки рунной пулей може…",
    source: "Runic Shot / Рунный Выстрел", reader: "module/rules/runic-shot.mjs::runicShotBonus (combat/attack.mjs), module/combat/pitati.mjs::weaveRunicPower/dropWovenSustain, combat/psyker-pools.mjs (ступень действия), combat/psyker-elite-hooks.mjs (Клин)"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Ревенант — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.revenant.pactProtection": {
    label: "Трейт From Beyond вызван связью его души с демоническим патроном, и (по крайней мере изначально) его разум не сильно отличается от человечес…",
    source: "Pact Protection / Защита Пакта (Ревенант)", reader: "module/hooks.mjs гейт Теста Сопротивления → rules/pact-traits.mjs pactProtectionNote (карточка для Телепатии по носителю)"
  },
  "trait.elitnyeArhetipy.revenant.shadowOfVengeance": {
    label: "Считает Навыки Inquiry, Interrogate, Security и Stealth дружественными, а Acrobatics и Dodge — нейтральными, независимо от покровительства.",
    source: "Shadow of Vengeance / Тень Отмщения", reader: "module/rules/item-rules.mjs aptOverride (ally/neutral) → rules/aptitude-overrides.mjs resolveAptitudeOverride → rules/advance-category.mjs"
  },
  "trait.elitnyeArhetipy.revenant.vengeanceWeapon": {
    label: "Выбирает одно оружие Редкостью 1 или ниже (Космодесантники считают по Редкости аналогов для людей). Может сделать это оружие Best.",
    source: "Vengeance Weapon / Оружие Отмщения", reader: "ЧАСТИЧНО (19.11.2026): записи Конструктора на Черте — галочка testMod +10 к атаке; остальное пишет в чат кнопка-памятка, считает ГМ"
  },
  "trait.elitnyeArhetipy.revenant.vengefulOne": {
    label: "Получает неизлечимое ментальное расстройство «Ненависть» на Тяжести 0 (не может опуститься ниже 0);",
    source: "Vengeful One / Мстительный", reader: "ЧАСТИЧНО (19.11.2026): kind:script scriptOnGrant на Черте — sheets/tabs/disorders.mjs::grantStartingDisorder кладёт неизлечимое расстройство с нижним пределом Тяжести; rules/pact-disorder.mjs + хук createItem (hooks.mjs) поднимают предел на 1 за Стадию Пакта. Остальной текст Черты — памятка в чат, ведёт ГМ"
  },
  "trait.elitnyeArhetipy.revenant.vengefulSpirit": {
    label: "Демон-покровитель при заключении Пакта отрывает от себя крохотную частичку своей сущности, формируя из неё мелкого демона,",
    source: "Vengeful Spirit / Мстительный Дух", reader: "РЕАЛИЗОВАНО (Sahara 22-dbc-114): механика — записи Конструктора на Черте в паке и их читатели; что сделано и что остаётся вручную — в notes Черты"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Секутор — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.sekutor.lumberingGiant": {
    label: "Массивный фрейм прочен, но медлителен. Весит 1,2 тонны, получает +10 Ран, но не может совершать Бег,",
    source: "Lumbering Giant / Громыхающий Гигант", reader: "запись Конструктора в паке Черты: kind:wounds (+10 к максимуму Ран); без Бега и Прыжков, Натиск ≤ Полного Движения (не больше SPD×2 за действие) — module/rules/heavy-body.mjs (module/rules/character/movement.mjs, module/combat/movement-actions.mjs::declareRun/showJumpDialog). Вручную: вес 1,2 т, автопровал Stealth на бесшумность, сумма движений за Ход (Полудвижение + Полное) не меряется"
  },
  "trait.elitnyeArhetipy.sekutor.paladinFrame": {
    label: "Фрейм почти полностью заменяет тело, оставляя головной и спинной мозг. Оборудован всеми кибернетическими чувствами Best.Q,",
    source: "Paladin Frame / Фрейм Паладина", reader: "записи Конструктора на Черте: kind:talent выдаёт Stonewall / Стена; kind:equipment с equipInstall выдаёт и сразу ставит бионику Best.Q (глаза ×2, слух, нюх, руки ×2 + руки-оружие ×2, ноги ×2) — apps/mechanics.mjs::grantedInstallFlag (27.11.2026). Вручную: винтовки на баллистических мехадендритах"
  },
  "trait.elitnyeArhetipy.sekutor.structuralAnalysis": {
    label: "Церебральные импланты позволяют определять слабые места в любой структуре и поражать их. Проводя одиночную Избирательную атаку,",
    source: "Structural Analysis / Структурный Анализ", reader: "запись Конструктора в паке Черты: capability damage.structuralAnalysis → module/combat/attack.mjs (structuralBonus), правило module/rules/mechanicus-monk-traits.mjs. Не смоделировано: несовместимость с другой мозговой бионикой"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Сибарит — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.sibarit.powerOfStrength": {
    label: "Может использовать Intimidate вместо Command; командуя своим отрядом, получает +15 на тесты командования.",
    source: "Power of Strength / Власть Силы", reader: "ЧАСТИЧНО (19.11.2026): записи Конструктора на Черте — галочка testMod +15 к Командованию; остальное пишет в чат кнопка-памятка, считает ГМ"
  },
  "trait.elitnyeArhetipy.sibarit.tyrantSReputation": {
    label: "Теряет Inf, если подчинённый подрывает его репутацию отказом подчиняться, бездействием или громким провалом: от 1 Inf за неподчинение до 10…",
    source: "Tyrant's Reputation / Репутация Тирана", reader: "ЧАСТИЧНО (19.11.2026): записи Конструктора на Черте — testMod ceil(infv/2) к Запугиванию, сам; остальное пишет в чат кнопка-памятка, считает ГМ"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Скорбные_Пасти — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.skorbnyePasti.markOfRevenge": {
    label: "Обладая именем, изображением, каплей крови, подписью или личным предметом существа, может объявить на него Метку Мести. Пока метка держится,",
    source: "Mark of Revenge / Метка Мести", reader: "ПРАВИЛО СТОЛА, механики нет (решение владельца 14.11.2026): кнопка-памятка kind:script на Черте пишет её текст в чат; применяет и считает ГМ"
  },
  "trait.elitnyeArhetipy.skorbnyePasti.theTimeHasCome": {
    label: "Появляясь в материальном мире в 500 м от цели с меткой, гасит все осветительные приборы в 100 м от неё,",
    source: "The Time Has Come / Время Пришло", reader: "ПРАВИЛО СТОЛА, механики нет (решение владельца 14.11.2026): кнопка-памятка kind:script на Черте пишет её текст в чат; применяет и считает ГМ"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Скульптор_Плоти — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.skulptorPloti.insanelyMalleable": {
    label: "Власть над собственной плотью позволяет изменять её за секунды. За полудействие может потратить Очко Бесчестия и пройти тест Medicae−10,",
    source: "Insanely Malleable / Безумно Податливый", reader: "module/combat/flesh-sculptor.mjs useInsanelyMalleable / malleableHour / malleableRedistribute"
  },
  "trait.elitnyeArhetipy.skulptorPloti.riteOfFleshmolding": {
    label: "Имея доступ к операционной, освящённой как храм Слаанеш, к одному подопытному и хотя бы одному донору (разумные существа),",
    source: "Rite of Fleshmolding / Ритуал Лепки Плоти", reader: "module/combat/flesh-sculptor.mjs useFleshmolding (тест, Успехи, выдача Трейтов из компендиума, крит Провала)"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Суккуб — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.sukkub.brideOfDeath": {
    label: "Если при Быстрой или Молниеносной атаке число попаданий меньше ⅓ (окр. вверх) A.b персонажа, оно становится равно ⅓ (окр. вверх) A.b.",
    source: "Bride of Death / Невеста Смерти", reader: "ПРАВИЛО СТОЛА до задачи Sahara 20-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  "trait.elitnyeArhetipy.sukkub.brutalChargeWsB": {
    label: "Дополнительный урон при Натиске, равный Бонусу Оружейного Мастерства.",
    source: "Brutal Charge (WS.b) / Жестокий Натиск", reader: "module/combat/attack.mjs brutalChargeDamageBonus() — по имени Черты (Brutal Charge (WS.b) / Жестокий Натиск): +WS.b к урону Натиска и Верховой Атаки, ключа Конструктора нет"
  },
  "trait.elitnyeArhetipy.sukkub.stormOfBlades": {
    label: "Доступна Стойка Суккуба; её можно совмещать со Стойкой Гекатрии, имея сразу две. Стойка Суккуба (парное оружие одного типа): когда персонаж…",
    source: "Storm of Blades / Шторм Клинков", reader: "ПРАВИЛО СТОЛА до задачи Sahara 20-dbc-114 (Doom Crusade): кнопка-памятка kind:script пишет текст Черты в чат; механика ждёт задачу, пока считает ГМ"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Т_мный_Апостол — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.tMnyyApostol.darkDevotion": {
    label: "Может потратить Очко Бесчестия, чтобы соорудить монумент Разрушительным Силам. Время и ресурсы зависят от амбиций (алтарь из ритуально распя…",
    source: "Dark Devotion / Тёмное Поклонение", reader: "см. ability.darkDevotion (Sahara 1-54b9)"
  },
  "trait.elitnyeArhetipy.tMnyyApostol.harbingerOfHeresy": {
    label: "Опытный религиозный оратор. Может социально воздействовать в 10 раз на больше целей, чем обычно. Может потратить Очко Бесчестия,",
    source: "Harbinger of Heresy / Предвестник Ереси", reader: "см. ability.harbingerOfHeresy (Sahara 1-54b9)"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Тенеткач — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.tenetkach.daemonic3": {
    label: "+3 к рейтингу Daemonic.",
    source: "Daemonic (+3) / Демонический", reader: "ActiveEffect на самой Черте: system.characteristics.t.bonusFx +3 (Бонус Стойкости, как Unnatural T) — module/rules/character.mjs; включается эффектом предмета, не ключом Конструктора. Остальные эффекты Daemonic — вручную"
  },
  "trait.elitnyeArhetipy.tenetkach.daemonic32": {
    label: "+3 к рейтингу Daemonic.",
    source: "Daemonic (+3) / Демонический", reader: "ActiveEffect на самой Черте: system.characteristics.t.bonusFx +3 (Бонус Стойкости, как Unnatural T) — module/rules/character.mjs; включается эффектом предмета, не ключом Конструктора. Остальные эффекты Daemonic — вручную"
  },
  "trait.elitnyeArhetipy.tenetkach.daemonic33": {
    label: "+3 к рейтингу Daemonic.",
    source: "Daemonic (+3) / Демонический", reader: "ActiveEffect на самой Черте: system.characteristics.t.bonusFx +3 (Бонус Стойкости, как Unnatural T) — module/rules/character.mjs; включается эффектом предмета, не ключом Конструктора. Остальные эффекты Daemonic — вручную"
  },
  "trait.elitnyeArhetipy.tenetkach.lordOfDarkness": {
    label: "В радиусе Daemonic метров любые источники света затухают независимо от природы. Псайкеры-пироманты могут применять силы,",
    source: "Lord of Darkness / Владыка Тьмы", reader: "ЧАСТИЧНО (19.11.2026): записи Конструктора на Черте — psyker.alwaysBound; остальное пишет в чат кнопка-памятка, считает ГМ"
  },
  "trait.elitnyeArhetipy.tenetkach.theExaltedMandrake": {
    label: "Получает Multiple Arms (+2). Руки из чистой тьмы игнорируют E(Ls) урон и существуют в любой зоне.",
    source: "The Exalted Mandrake / Возвышенный Мандрагор", reader: "запись Конструктора в паке Черты: kind:trait выдаёт Multiple Arms (+2) (module/rules/hands.mjs isMultipleArmsTrait, module/combat/attack-limit.mjs). Не смоделировано: «руки из чистой тьмы игнорируют E(Ls) урон и существуют в любой зоне»"
  },
  "trait.elitnyeArhetipy.tenetkach.theExaltedMandrake2": {
    label: "Получает Multiple Arms (+2). Руки из чистой тьмы игнорируют E(Ls) урон и существуют в любой зоне.",
    source: "The Exalted Mandrake / Возвышенный Мандрагор", reader: "запись Конструктора в паке Черты: kind:trait выдаёт Multiple Arms (+2) (module/rules/hands.mjs isMultipleArmsTrait, module/combat/attack-limit.mjs). Не смоделировано: «руки из чистой тьмы игнорируют E(Ls) урон и существуют в любой зоне»"
  },
  "trait.elitnyeArhetipy.tenetkach.theExaltedMandrake3": {
    label: "Получает Multiple Arms (+2). Руки из чистой тьмы игнорируют E(Ls) урон и существуют в любой зоне.",
    source: "The Exalted Mandrake / Возвышенный Мандрагор", reader: "запись Конструктора в паке Черты: kind:trait выдаёт Multiple Arms (+2) (module/rules/hands.mjs isMultipleArmsTrait, module/combat/attack-limit.mjs). Не смоделировано: «руки из чистой тьмы игнорируют E(Ls) урон и существуют в любой зоне»"
  },
  "trait.elitnyeArhetipy.tenetkach.theExaltedMandrake4": {
    label: "Получает Multiple Arms (+2). Руки из чистой тьмы игнорируют E(Ls) урон и существуют в любой зоне.",
    source: "The Exalted Mandrake / Возвышенный Мандрагор", reader: "запись Конструктора в паке Черты: kind:trait выдаёт Multiple Arms (+2) (module/rules/hands.mjs isMultipleArmsTrait, module/combat/attack-limit.mjs). Не смоделировано: «руки из чистой тьмы игнорируют E(Ls) урон и существуют в любой зоне»"
  },
  "trait.elitnyeArhetipy.tenetkach.theExaltedMandrake5": {
    label: "Получает Multiple Arms (+2). Руки из чистой тьмы игнорируют E(Ls) урон и существуют в любой зоне.",
    source: "The Exalted Mandrake / Возвышенный Мандрагор", reader: "запись Конструктора в паке Черты: kind:trait выдаёт Multiple Arms (+2) (module/rules/hands.mjs isMultipleArmsTrait, module/combat/attack-limit.mjs). Не смоделировано: «руки из чистой тьмы игнорируют E(Ls) урон и существуют в любой зоне»"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Тех_Ассасин — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.tehAssasin.assassinFrame": {
    label: "Фрейм почти полностью заменяет тело, оставляя только головной и спинной мозг, биологические глаза и уши.",
    source: "Assassin Frame / Фрейм Ассасина", reader: "записи Конструктора на Черте — testMod +10 S, +10 A, +20 Карабканье (сами), +20 Атлетика-прыжки (галочка), Талант Sprint; Haywire −4 для бионики — rules/tech-assassin.mjs::assassinFrameHaywireReduction → combat/damage.mjs::_applyHaywire (27.11.2026). Вручную: скрытые полости"
  },
  "trait.elitnyeArhetipy.tehAssasin.paradoxVeil": {
    label: "Наполовину технологическое, наполовину демоническое устройство стирает его с восприятия любых технологических сенсоров и Ноосферы: микрофоны…",
    source: "Paradox Veil / Вуаль Парадокса", reader: "module/combat/tech-assassin.mjs::useParadoxVeil (режим раз в Раунд) + rules/tech-assassin.mjs::paradoxVeilRules (источник eliteMech2: автопровал Внимательности Механикум с Чертой Machine)"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Укротитель — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.ukrotitel.beastMaster": {
    label: "Игнорирует Inf для подчинения Миньонов-Зверей и увеличивает максимум миньонов на P.b×2. Его звери в его присутствии игнорируют страх,",
    source: "Beast Master / Мастер Зверей", reader: "ЧАСТИЧНО (19.11.2026): записи Конструктора на Черте — minion.ignoreInfamy.beast; остальное пишет в чат кнопка-памятка, считает ГМ"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Чемпион_Терминатор — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.chempionTerminator.gracefulGiant": {
    label: "Двигается в Терминаторской броне почти так же непринуждённо, как в обычной. Уменьшает штраф к A на 10, увеличивает Max.A на 10,",
    source: "Graceful Giant / Изящный Гигант", reader: "module/rules/terminator-armour.mjs — hasGracefulGiant: gracefulGiantPenaltyReduction (rules/character.mjs, штраф A −10), gracefulGiantAgilityBonus (combat/armor-mods.mjs::armorAgilityCap, Max.A +10), terminatorDodgeVerdict (combat/defense.mjs::_performDodge — Уклонение в Терминаторской броне разрешено со штрафом −10)"
  },
  "trait.elitnyeArhetipy.chempionTerminator.legendaryPlate": {
    label: "Терминаторская броня — символ могущества среди Космодесантников Хаоса. В общении с другими Космодесантниками и персонажами с Талантом Ancien…",
    source: "Legendary Plate / Легендарные Латы", reader: "ЧАСТИЧНО (19.11.2026): записи Конструктора на Черте — галочка testMod +20 к тестам Inf; остальное пишет в чат кнопка-памятка, считает ГМ"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Чернокнижник — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.chernoknizhnik.darkArts": {
    label: "Работает аналогично Трейту Psyker (PR2), но исключительно в части использования психосил.",
    source: "Dark Arts / Тёмные Искусства", reader: "psyker.alwaysBound (Конструктор) + rules/warlock-talents.mjs::darkArtsGate/darkArtsPrCap/darkArtsDetectBonus → psyker-elite-hooks.mjs, rules/character/final-pools.mjs, combat/psy-detect.mjs, hooks.mjs (Оглушение), combat/attack.mjs (Психосиловое оружие)"
  },
  "trait.elitnyeArhetipy.chernoknizhnik.transcription": {
    label: "Нуждается в глубоком понимании механизмов, а не инстинктивном. Не имеет врождённого фокуса ни на одну психодисциплину, кроме божественных.",
    source: "Transcription / Транскрипция", reader: "ЧАСТИЧНО (21.11.2026): module/combat/warlock.mjs::useTranscription (дни обучения, тест)"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Чумной_Десантник — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.chumnoyDesantnik.abominablePhysiology": {
    label: "Болезни и паразиты делают его невероятно живучим. Не получает негативных эффектов болезней и ядов (в т.ч. наркотиков), если сам не пожелает.",
    source: "Abominable Physiology / Отвратная Физиология", reader: "module/combat/plague-marine.mjs::abominableOnHit, module/rules/disease-immunity.mjs (Sahara 1-54b9)"
  },
  "trait.elitnyeArhetipy.chumnoyDesantnik.infectiousMiasma": {
    label: "Раз за бой может потратить Очко Бесчестия, выпустив облако демонических мух и трупных газов.",
    source: "Infectious Miasma / Заразные Миазмы", reader: "module/combat/plague-marine.mjs::activateInfectiousMiasma, module/combat/plague-marine.mjs::processMiasmaTurnStart (Sahara 1-54b9)"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Чумной_Монах — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.chumnoyMonah.carrionEater": {
    label: "За 7 минут может сожрать труп разумного существа на расстоянии рукопашной атаки, восстанавливая 1d5 + T.b Ран, т.к.",
    source: "Carrion Eater / Пожиратель Мертвечины", reader: "module/combat/plague-monk.mjs devourCorpse (лечение 1d5+T.b, +1d5 рейтинга Unnatural T за благословенный труп)"
  },
  "trait.elitnyeArhetipy.chumnoyMonah.corpsePoison": {
    label: "Безоружные атаки Монаха получают свойства Toxic (2) и Corrosive (2). Может за полное действие измазать одно своё оружие ближнего боя в трупн…",
    source: "Corpse Poison / Трупный Яд", reader: "записи Конструктора в паке Черты: kind:attackProp (безоружные атаки получают Toxic (2) и Corrosive (2)) — module/rules/item-rules.mjs → module/combat/weapon-properties.mjs. Не смоделировано: смазать оружие ближнего боя на Cor.b Раундов"
  },
  "trait.elitnyeArhetipy.chumnoyMonah.feveredSpeed": {
    label: "Энергия жизни, расходящаяся от вздутого паразитами живота, придаёт ему неестественную дёрганую скорость.",
    source: "Fevered Speed / Горячечная Скорость", reader: "module/combat/plague-monk.mjs useFeveredSpeed; рейтинг — rules/plague-monk-talents.mjs feverState, ActiveEffect t.bonusFx; яд на оружии — feverPoisonProps (combat/weapon-mods.mjs)"
  },
  "trait.elitnyeArhetipy.chumnoyMonah.forsakeTheFlame": {
    label: "Благословения монаха отрицают оружие, что сжигает плоть, изгоняя её из цикла жизни и смерти. Не может использовать оружие,",
    source: "Forsake the Flame / Отвергни Пламя", reader: "запись Конструктора в паке Черты: capability weapon.noEnergy → module/sheets/attack/dialog.mjs (отказ атаки оружием E Dmg), правило module/rules/mechanicus-monk-traits.mjs"
  },
  "trait.elitnyeArhetipy.chumnoyMonah.putrescenceWithin": {
    label: "Благословенные паразиты в плоти монаха защищают его от вреда, а их дары разрушают и размягчают оружие.",
    source: "Putrescence Within / Гниль Внутри", reader: "РЕАЛИЗОВАНО (Sahara 12-dbc-114-0075): механика — записи Конструктора на Черте в паке и их читатели; что сделано и что остаётся вручную — в notes Черты"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Шумовой_Десантник — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.shumovoyDesantnik.dreadWail": {
    label: "Раз за бой может потратить Очко Бесчестия, чтобы перегрузить динамики и звуковые усилители брони: до начала следующего Хода усилить Dmg и Pe…",
    source: "Dread Wail / Грозный Вопль", reader: "module/combat/dread-wail.mjs + apps/dread-wail-dialog.mjs (wdbc-sk8s)"
  },
  "trait.elitnyeArhetipy.shumovoyDesantnik.intoxicatingUproar": {
    label: "Шумовой Десантник слышит каждый щелчок и выстрел на поле боя, опьянён шумами смерти. Получает +20 на все тесты слуха и не может быть застигн…",
    source: "Intoxicating Uproar / Пьянящий Рёв", reader: "module/rules/noise-marine.mjs::noiseMarineRules + Механика Черты (Sahara 1-54b9)"
  },
  // ── Черты: packs-src/traits/Элитные_архетипы\Электрожрец — Фаза 2, capability-документация ──
  "trait.elitnyeArhetipy.elektrozhrets.electropriestCoils": {
    label: "Сеть накопителей и эмиттеров расходится через тело от блока священных машин на спине;",
    source: "Electropriest Coils / Катушки Электрожреца", reader: "ЧАСТИЧНО (21.11.2026): rules/electropriest.mjs — максимум заряда (character/final-pools.mjs), SPD (character/movement.mjs), Инициатива, Уклонение/Внимательность (источник eliteMech2), Компенсатор и Люминен (sheets/tabs/tech.mjs), Brutal Charge (½W.b) рукопашному E(El) (combat/attack.mjs::coilsBrutalCharge); кнопки combat/electropriest.mjs. Одежда без AP — ГМ"
  },
  "trait.elitnyeArhetipy.elektrozhrets.motiveStimulation": {
    label: "Считает S, T и A дружественными Характеристиками независимо от Покровительства, за счёт постоянной электростимуляции мышц, придающей тонус,",
    source: "Motive Stimulation / Мотивирующая Стимуляция", reader: "записи Конструктора в паке Черты: capability aptOverride (characteristic s, t, ag — дружественные) → rules/advancement (склонности)"
  },
  "trait.elitnyeArhetipy.elektrozhrets.powerFromFlesh": {
    label: "Все эффекты Архетипа (включая бонусы к Характеристикам) действуют только с фреймом Хоминис и теряются при установке другого Фрейма.",
    source: "Power From Flesh / Сила Из Плоти", reader: "module/rules/electropriest.mjs::electropriestActive/otherFrameInstalled (Черты-фреймы архетипов + установленный имплант-фрейм, кроме Хоминис — rules/frames.mjs::nonHominisFrameInstalled) → rules/archetype-suppression.mjs → apps/mechanics.mjs::syncArchetypeSuppression (флаги на Талантах/Чертах и бонусах Архетипа)"
  },
  // ── Дары Богов Хаоса (wdbc-1rno) — активные/условные способности без
  // подходящего поля Конструктора, заглушка данными, reader пуст сознательно ──
  "gift.khorne.bloodAnointed": {
    label: "Реализовано в основном (wdbc-1rno): не перегружающийся щит-дефлектор 1-44 от стрелковых атак/взрывов, если персонаж в предыдущий Ход не стрелял и был связан в рукопашной. Выдаётся тем же тактом конца Хода, что и Щит Праздности (module/combat/turn-state-shield.mjs::processTurnStateShieldsTurnEnd, bloodAnointedRating) — «не стрелял» читает rules/turn-flags.mjs::attackedThisTurn+weaponClass, «связан» — реальный Базовый/Глубокий контакт с враждебным токеном личного масштаба (combat/free-attack.mjs::enemyContactTokenDocs, та же геометрия, что у Свободной Атаки). «Только от стрелковых/взрывов» — щит несёт флаг turnStateShieldRangedOnly, combat/damage.mjs::_rollActiveShield вовсе не рассматривает такой щит против рукопашного попадания (не «не срабатывает» — не участвует в выборе). НЕ реализовано: альтернативный триггер «шёл в направлении к противнику» — движок не хранит позицию НАЧАЛА Хода отдельно от текущей, посчитать «стало ближе к врагу» нечем (персонаж, весь Ход шедший к врагу, но не дошедший до контакта, щита не получит — реальный пробел, не выдумываю тест на его закрытие); эскалация 1-44→1-88 «измазан кровью» — состояние нигде не отслеживается и книга не даёт для него ни триггера, ни числа для автоопределения.",
    source: "Дар Кхорн (Blood-Anointed)",
    reader: "module/combat/turn-state-shield.mjs::bloodAnointedRating/processTurnStateShieldsTurnEnd (выдача, читает combat/free-attack.mjs::enemyContactTokenDocs), module/combat/damage.mjs::_rollActiveShield (фильтр RANGED_ONLY_FLAG), такт — module/hooks.mjs::updateCombat"
  },
  "gift.khorne.bloodFlame": {
    label: "Полудействие+1R себе: рукопашное оружие получает Power Field+Flame, +2 Dmg за убийство (макс +8), ломается после боя",
    source: "Дар Кхорн (Blood Flame)",
    reader: "module/apps/blood-flame.mjs::activateBloodFlame (кнопка на листе Дара) / module/rules/blood-flame.mjs::bloodFlameDamageBonus (читает module/combat/attack.mjs на каждый бросок урона) / module/combat/blood-flame.mjs::registerBloodFlameKill (module/hooks.mjs, кнопка «Констатировать смерть»)/clearBloodFlameBuffs (module/hooks.mjs::deleteCombat — ломает оружие)"
  },
  "gift.khorne.bronzeMyrmidon": {
    label: "РЕАЛИЗОВАНО ЧАСТИЧНО (15.09.2026, wdbc-1rno.1): Трейт Machine(+½Cor.b) в Ярости — отдельная запись kind:trait/when.requireRage (wdbc-wyr3). Редирект попаданий: пока Трейт активен, «Сочленение / Шея» и «Глаз (Голова)» резолвятся дальше (AP, крит-таблица) как попадания в «Рука»/«Голова» — module/rules/bronze-myrmidon.mjs, подключено в module/combat/damage.mjs::applyDamageToActor. «Конечности» книга не уточняет какая — взят генерик «Рука» (по аналогии с уже принятыми в системе неопределённостями стороны). «Визор» как отдельное место попадания в системе не существует — по прямому указанию пользователя приравнен к уже существующей цели «Глаз (Голова)» (Избирательная атака). Честная цена: редирект узнаётся только когда защищающийся уже выбран (module/combat/damage.mjs, при применении урона) — в исходной карточке атаки (attack.mjs) метка ещё показывается нередиректированной, тот же компромисс, что у Compression. «Тот же приём применён к скакуну/технике при верховой/пилотируемой» — НЕ проверено/не реализовано (отдельная сущность, вне объёма этой миграции).",
    source: "Дар Кхорн (Bronze Myrmidon)",
    reader: "module/rules/bronze-myrmidon.mjs (hasActiveMachineTrait/redirectHitLocationForMachine), module/combat/damage.mjs (applyDamageToActor — редирект перед резолвом AP/крита)"
  },
  "gift.khorne.countenanceOfKhorne": {
    label: "+20/+30 социальные тесты (солдаты/воины ⇄ смертные последователи) и +10 Запугивание против прочих механизированы тремя записями kind:\"testMod\" на этом же предмете. Общий остаток четырёх Даров «Лик <Бога>» (wdbc-1rno) реализован ОБЩИМ модулем module/rules/countenance-of-gods.mjs: свободное действие −1 Очко Бесчестия → рейтинг Страха 3 (флаг + чат-карточка с текстом исключения/особой реакции — тот же уровень автоматизации, что Dread Wail: применение к конкретному тесту Страха остаётся отметкой вручную, книга не даёт этой способности радиуса). «Демоны Кхорна ниже Герольда признают авторитет при Inf 30+» — ЧЕСТНО НЕ механизировано: Командование в системе не гейтит НИКОГО по готовности слушать конкретного командира (module/rules/command.mjs решает только какие эффекты доходят до типа актора), обходить нечего — признание авторитета не меняет ни одной цифры теста.",
    source: "Дар Кхорн (Countenance of Khorne)",
    reader: "module/rules/countenance-of-gods.mjs (buildCountenanceFearFlag/COUNTENANCE_INFO), packs-src Countenance_of_Khorne (entry countenanceOfGods-khorne-fear) — исполняется module/apps/item-script.mjs::executeItemCode"
  },
  "gift.khorne.crimsonAngel": {
    label: "Выдача автоматизирована (2 кнопки на предмете: «Получить Flyer» проверяет видимую Ненавистную цель, «Снять Flyer»). Снятие ПО УСЛОВИЮ («не двигался к ней/не атаковал в свой Ход») не автоматизировано — turn-flags.mjs не хранит цель движения/атаки, только сам факт",
    source: "Дар Кхорн (Crimson Angel)",
    reader: "module/rules/crimson-angel.mjs nearestVisibleHatredTarget() — packs-src Crimson_Angel, записи kind:\"script\" (crimsonAngel-grant/crimsonAngel-revoke), исполняются module/apps/item-script.mjs::executeItemCode"
  },
  "gift.khorne.eternalWarrior": {
    label: "Умирая в Ярости — раз за сессию бесплатное Чудесное Спасение/Божественная Защита (без траты Бесчестия/Порчи), либо за Очко Бесчестия при дальней стрелковой смерти",
    source: "Дар Кхорн (Eternal Warrior)",
    reader: "module/combat/eternal-warrior.mjs (wdbc-sk8s) — eternalWarriorEligible/eternalWarriorFreeSaveAvailable/markEternalWarriorUsed; module/sheets/tabs/death.mjs::_resolveFateSave(eternalWarrior). «Дистанция Натиска до убийцы» не отслеживается движком — путь FLAT (1 Очко Бесчестия) подтверждается самим игроком флажком в диалоге, не автоопределением."
  },
  "gift.khorne.eyeOfChallenge": {
    label: "Выбор 4 сильнейших воинов из всех видимых — решение ГМа за столом, не смоделировано, capability покрывает эту половину. Вторая половина реализована (wdbc-1rno) двумя записями kind:\"script\" на этом же предмете: «сконцентрироваться на цели» (цена 1 Бесчестие) проверяет поле зрения (isTokenInSight), честно читает WS/S/Parry-ранг/владение Талантами группы «Берсерк» реального актора цели (talentGroupOf) и запускает 60-секундный срок; «вызов брошен» снимает срок без штрафа (сам факт вызова — событие за столом, как у Challenge of Honour). Истёкший срок — 2d10+8 непоглощаемого урона чемпиону — снимает module/combat/eye-of-challenge.mjs::processEyeOfChallengeDeadline на updateWorldTime/updateCombat (hooks.mjs)",
    source: "Дар Кхорн (Eye of Challenge)",
    reader: "packs-src/mutations/Дары_Богов/Кхорн/Eye_of_Challenge___Око_Вызова_bgJDJagGDH4WqPZH.json (entries eyeOfChallenge-reveal/eyeOfChallenge-confirm) + module/combat/eye-of-challenge.mjs, hooks.mjs (updateWorldTime/updateCombat)"
  },
  "gift.khorne.fatherOfBattle": {
    label: "Полудействие: само видение (следующее действие к цели) — чистая ГМ-подсказка за столом, движку сверять не с чем, capability покрывает эту половину. Вторая половина реализована (wdbc-1rno) записью kind:\"script\" на этом же предмете: кнопка «▶ Запустить» спрашивает честное подтверждение обоих условий книги (путь пройден целиком без отклонений, миссия вообще давала Бесчестие) и при согласии поднимает Очко Бесчестия в пуле сверх обычного",
    source: "Дар Кхорн (Father of Battle)",
    reader: "packs-src/mutations/Дары_Богов/Кхорн/Father_of_Battle___Отец_Битвы_pQ0ypCOCEl4SDqJf.json, запись kind:\"script\" (id fatherOfBattle-script) — исполняется module/apps/item-script.mjs::executeItemCode"
  },
  "gift.khorne.handOfKhorne": {
    label: "Основная рука: +8 AP, ×2 S.b в атаках ею, +2 Размера при парировании этой рукой; стрелковые атаки этой рукой автопровальны",
    source: "Дар Кхорн (Hand of Khorne)",
    reader: "module/apps/hand-of-khorne.mjs::chooseHandOfKhorneHand (кнопка на листе Дара, выбор руки + запись kind:\"armour\" +8 AP) / module/rules/hand-of-khorne.mjs::isHandOfKhorneWeapon (читает module/combat/attack.mjs — ×2 S.b, автопровал стрельбы; module/combat/defense.mjs — +2 Размера атакующего при Парировании)"
  },
  "gift.khorne.knightOfKhorne": {
    label: "Реализовано (wdbc-1rno): готовый Ритуал «Призыв Связанного Скакуна (Кхорн)» — простым 5-минутным ритуалом без теста призывает Джаггернаута из Бестиария сразу Миньоном без слота, с реальным тикающим сроком дестабилизации (1d10+2×W.b−Inf.b Раундов, растёт по ступеням Завесы), который стоит, пока чемпион верхом. Владычество против СВОЕГО скакуна — автопобеда без теста (та же isOwnArmiger, что у Оруженосца). Второй Ритуал того же Дара вселяет демона в уже имеющегося скакуна/технику чемпиона (без нового Актора): +8 AP ТОЛЬКО от стрелковых атак (module/combat/damage.mjs, читает !melee), доп. кубик урона на встроенное оружие ближнего боя скакуна/техники (бьёт по system.damage embedded-оружия) и доп. кубик урона Тарана (module/combat/vehicle.mjs::_resolveRam, складывается с бонусом за скорость, не заменяет его). НЕ реализовано: форма «Вселение» отдельно от «Истинной Формы» — книга не даёт им разной механики в контексте ЭТОГО Дара (намеренно, оба исхода — призыв в Истинную Форму); освобождение демона из скакуна/техники — книга не описывает его явно для этого Дара (в отличие от оружия Оруженосца, где прямо сказано «оружие уничтожается»), поэтому решение стола.",
    source: "Дар Кхорн (Knight of Khorne)",
    reader: "packs-src/mutations/Дары_Богов/Кхорн/Knight_of_Khorne___Рыцарь_Кхорна_qA0S0sVfQLF9EbF4.json (entries knightOfKhorne-ritual/-ritual-mount) + packs-src/rituals/Архетипа/Summon_the_Bound_Mount___Призыв_Связанно_KnightKhorneR1ax.json + Bind_the_Mount_into_a_Vehicle___Вселение_KnightKhMountS1a.json; module/apps/demon-mount.mjs::bindDemonMount, module/apps/demon-summon.mjs::spawnDemonOnScene ({startDestabilize}), module/rules/demon-destabilize.mjs + module/combat/demon-destabilize.mjs (тикающий срок), module/rules/mount.mjs (mountRangedApBonus/mountRamExtraDie — геттеры), module/combat/damage.mjs (+8 AP не-рукопашным), module/combat/vehicle.mjs::_resolveRam (доп. кубик Тарана)"
  },
  "gift.khorne.livingWeapon": {
    label: "Полудействие+1 Бесчестия: до конца боя оружие/импровизированное оружие в руке нельзя выбить, +10 WS, Баланс до 0, Pen до Cor.b, теряет Primitive/получает Reinforced (импровизированное: без штрафа −20, +1 кубик, ×2 S.b). Disarm-часть подключена под combat.cannotBeDisarmed (wdbc-egll), гейтится system.activatable/active (isItemActive) — кнопка на листе включает/выключает предмет целиком, полудействие/1 Бесчестие на вход и конец боя/сцены на выход — вручную. +10 WS/Баланс/Pen/Reinforced-Primitive — ещё не заведены (нужен профиль оружия в руке, отдельная работа).",
    source: "Living Weapon / Живое Оружие (Дар Кхорна, packs-src/mutations/Дары_Богов/Кхорн)",
    reader: "module/data/item/mutation.mjs (activatable/active) + module/apps/effects.mjs::isItemActive case \"mutation\" — только capabilityKey combat.cannotBeDisarmed, остальное ещё не читается"
  },
  "gift.khorne.priestOfBloodshed": {
    label: "Реализовано (wdbc-1rno): кнопка kind:\"script\" на предмете, ограничена throttle раз-за-Раунд (scriptThrottleUnit:\"round\"). Игрок подтверждает событие сам (Кровотечение/смерть другого персонажа в 8м — автодетекта таких событий в системе нет, тот же принцип, что Tireless Warrior), скрипт кладёт временное Очко Бесчестия во flags.warhammer-dbc.tempInfamy (тратится как обычное, сгорает в конце следующего Хода — то же поле/срок, что и у Стервятника/Vulture).",
    source: "Дар Кхорн (Priest of Bloodshed)",
    reader: "packs-src/mutations/Дары_Богов/Кхорн/Priest_of_Bloodshed___Жрец_Кровопролития_PYgA6tKKRyvio3mE.json (entry priestOfBloodshed-script) — исполняется module/apps/item-script.mjs::executeItemCode, throttle раз-за-Раунд (rules/kind-outcome.mjs::markScriptRunUsed)"
  },
  "gift.khorne.purityOfBattle": {
    label: "Волна радиусом Cor.b м снимает боевые наркотики и психосилы — полное действие, −1 Очко Бесчестия. Реализовано (wdbc-1rno) записью kind:\"script\" на этом же предмете; волна реально снимает боевые наркотики (module/combat/purity-of-battle.mjs) и психосилы — И свои у каждой цели, И чужие, чья текущая цель поддержания — эта же цель (rules/psychic-sustain-target.mjs::sustainedTargetUuid, зеркально снимается на стороне источника). Техночудеса ЧЕСТНО не тронуты — type:\"techPower\" не несёт isSustained вообще нигде в схеме (тот же вывод, что уже задокументирован в rules/sundering.mjs). «Нельзя подвергаться повторно наложенным эффектам до конца боя/сцены» — не автоматизировано: потребовало бы гейта в каждой точке наложения наркотика/поддержания психосилы ради одной находки.",
    source: "Дар Кхорн (Purity of Battle)",
    reader: "module/combat/purity-of-battle.mjs (purityOfBattleWave/purgeBattleBuffsFrom), packs-src Purity_of_Battle (entry purityOfBattle-script) — исполняется module/apps/item-script.mjs::executeItemCode"
  },
  "gift.khorne.purityOfWrath": {
    label: "В Ярости: иммунитет к ядам/радиации/болезням и к Crippling/Piercing/Haywire/Shocking/Snare — иммунитет к 5 свойствам оружия реализован через weaponPropertyImmunityInRage.* (гейт по system.inRage), см. те записи; иммунитет к ядам/радиации/болезням (не свойства оружия, отдельная категория) остаётся неавтоматизированным",
    source: "Дар Кхорн (Purity of Wrath)",
    reader: "5 записей weaponPropertyImmunityInRage.{crippling,piercing,haywire,shocking,snare}"
  },
  "gift.khorne.redSun": {
    label: "Реализовано (wdbc-1rno) записью kind:\"script\" на этом же предмете (цена 1 Бесчестие, только в Ярости): реальный скан сцены (tokensWithinRadius 16м + isTokenInSight на каждого кандидата, тот же приём, что у Иконы Богохульства) и W+0 тест на каждого видящего нимб, при провале — реальное впадение в Ярость (system.inRage). «Не может пытаться выйти, пока видит нимб» — срок действия состояния, не число, отыгрывается за столом",
    source: "Дар Кхорн (Red Sun)",
    reader: "packs-src/mutations/Дары_Богов/Кхорн/Red_Sun___Красное_Солнце_TmfhLnait1zVvya9.json (entry redSun-ignite) — исполняется module/apps/item-script.mjs::executeItemCode"
  },
  "gift.khorne.theHunter": {
    label: "Реализовано (wdbc-1rno) записью kind:\"script\" на этом же предмете (цена 1 Бесчестие + 2 ОД полного действия): гейт видимого псайкера (nearestVisiblePsyker), реальный призыв Гончей Плоти (module/combat/the-hunter.mjs::spawnHunterHound — метка+синхронизация инициативы «сразу после чемпиона»), подсказка «ближайший псайкер» в карточке (автоатак в системе нет ни у одного существа — атаку ведёт игрок/ГМ). «Возвращается в Варп» — кнопка сама появляется в карточке «Констатировать смерть», если добыча убита именно этой Гончей",
    source: "Дар Кхорн (The Hunter)",
    reader: "packs-src/mutations/Дары_Богов/Кхорн/The_Hunter___Загонщик_cSEite9LGCwihpKz.json (entry theHunter-summon) — исполняется module/apps/item-script.mjs::executeItemCode"
  },
  "gift.khorne.tirelessWarrior": {
    label: "Кнопка «Убил рукопашной» на листе Дара (момент убийства подтверждает игрок, автодетекта нет — тот же принцип, что Blood Shield): снять 1 Усталость + восстановить 1d5-1 Ран ИЛИ урона в одну повреждённую Характеристику (диалог выбора). НЕ смоделировано: «засчитан 1 час здорового сна» — чисто нарративная бухгалтерия, в системе нет счётчика часов сна",
    source: "Дар Кхорн (Tireless Warrior)",
    reader: "module/apps/tireless-warrior.mjs::useTirelessWarriorKill (кнопка на листе, module/rules/tireless-warrior.mjs — арифметика)"
  },
  "gift.khorne.truthSeer": {
    label: "Автопобеда над обманом с Cor.b Успехами; иммунитет к галлюциногенам/Иллюзионизму, видит истинные формы/сквозь иллюзии — статус см. остальные записи блока mechanics. Преимущество на встречные тесты против Финта механизировано (wdbc-u0by, kind:\"reroll\", char:ws) — опциональная радиокнопка в диалоге Состязаний (module/combat/techniques.mjs::_showContestDialog, раньше вообще не читал реестр правил). Диалог общий для ОБЕИХ сторон контеста (инициатора и обороняющегося) — роль не различается программно, честное самоподтверждение игрока решает, отмечать ли галочку (тот же принцип, что у остальных опциональных перебросов); заодно шире книги — сработает на любом тесте WS, не только Финте",
    source: "Дар Кхорн (Truth-Seer)",
    reader: "module/rules/item-rules.mjs (kind:\"reroll\" → опциональный переброс), module/combat/techniques.mjs::_showContestDialog"
  },
  "gift.khorne.witchSeeker": {
    label: "+30 Выживание (выслеживание псайкеров) механизировано отдельной записью kind:\"testMod\" на этом же предмете. Capability покрывает ТОЛЬКО остаток, и он ПРОВЕРЕН заново (13.09.2026, повторно 15.09.2026): Awareness+0 (голая проверка Навыка — движку тут нечего добавить, персонаж и так может просто бросить Внимательность) поднимается до +30, ЕСЛИ псайкер манифестировал силы в этой сцене/бою — а «манифестировал силы В ЭТОЙ СЦЕНЕ» нигде не логируется: манифестация психосилы (sheets/tabs/psychic.mjs::showManifestDialog) не оставляет ни сценового, ни мирового следа «кто и когда кастовал». На 3+ Успехах опознаёт использованные психосилы, как при Крит. Успехе Пси-чутья — тоже упирается в тот же лог, которого нет: опознавать нечего без списка того, что было применено. Обе половины архитектурно упираются в ОДНУ отсутствующую сущность (общий сценовый журнал манифестаций психосил) — вынесена отдельным тикетом wdbc-1rno.4 (по просьбе пользователя, witchSeeker включён туда кандидатом).",
    source: "Дар Кхорн (Witch-Seeker)",
    reader: "ЧЕРЕЗ ЗАПИСИ (справка Аудита 04.12.2026): механика — отдельными записями Конструктора на том же предмете, см. label. "
  },
  "gift.nurgle.absurdlyFat": {
    label: "+10 аблативных Ран и авторегенерация 1/Ход (kind:\"poolMax\"/ablativeWounds); Размер +1 без влияния на SPD — kind:\"characteristic\"/charKey:\"sizeNoSpd\" (wdbc-w8ws)",
    source: "Дар Нургл (Absurdly Fat)",
    reader: "module/rules/wounds.mjs (ablativeAbsorb/applyWoundLoss/woundLossUpdates), module/combat/ablative-wounds.mjs (processAblativeWoundsTurnStart), module/apps/mechanics.mjs (characteristicEffectKey charKey:\"sizeNoSpd\" → system.sizeModNoSpd), module/rules/character.mjs (traitSizeModNoSpd, не идёт в calcMovement)"
  },
  "gift.nurgle.blackPhysician": {
    label: "Автоматизировано то, что считается (wdbc-1rno), записью kind:\"script\" ценой 2 ОД: 1 непоглощаемый R Dmg себе через общую арифметику потери Ран (woundLossUpdates), список подходящих тел в 2 м (порог «Раны −5 и ниже», тот же, что у Стервятника — понятия смерти в системе нет) с отсечкой по трём, и предел контроля Cor.b. НЕ выполняется движком само превращение трупов в зомби (A и I до 10, Раны ×2, снятие Навыков и не-оружейных Талантов): это разрушительная правка чужих акторов, а «призыва существа вне слотов Миньонов» в системе всё равно нет — карточка называет цели и правила, зомби готовит МИ",
    source: "Дар Нургл (Black Physician)",
    reader: "packs-src/mutations/Дары_Богов/Нургл/Black_Physician…json, запись kind:\"script\" (id blackPhysician-bleed, capabilityCostPool \"action\" ×2) — исполняется module/apps/item-script.mjs::executeItemCode (woundLossUpdates входит в его стандартные помощники), цена списывается module/combat/capability-cost.mjs"
  },
  "gift.nurgle.breathOfLife": {
    label: "Реализовано (wdbc-1rno) кнопкой «Вдохнуть жизнь» на листе Дара: цель берётся штатным таргетингом, Раны носителя уходят в 0 (и НЕ поднимаются, если уже были ниже — прямая оговорка книги), цель встаёт с 0 Ран со снятыми отрицательными, кнопка запирается до полного излечения Ран носителя. НЕ проверяется: «труп умер не более 3 дней назад» (понятия смерти и её времени в системе нет вовсе, разбор в шапке combat/deadly-effectiveness.mjs) и выбор Тзинчита/Слаанешита «остаться мёртвым либо потерять покровительство» — это решение игрока цели, не движка; оба уходят текстом в карточку",
    source: "Дар Нургл (Breath of Life)",
    reader: "module/rules/breath-of-life.mjs (чистая арифметика: woundsFullyHealed/breathOfLifeAvailable/breathOfLifeSelfWounds/revivedCorpseUpdate) + module/apps/breath-of-life.mjs::useBreathOfLife (кнопка), подключение — module/sheets/item-sheet.mjs + templates/item/parts/mutation.hbs"
  },
  "gift.nurgle.cancerousHealing": {
    label: "Полное действие: касание раненого (текущая цель game.user.targets) — диалог «Цель согласна»; без согласия — полноценная безоружная атака (showAttackDialogNoWeapon: WS/база/стойка/усталость, Уклонение/Парирование цели), эффект по кнопке в чат-карточке ПОСЛЕ подтверждённого попадания, не автоматически. Лечит Кровотечение/Crippling, даёт аблативные Раны = недостающим; −2 A/−2 S (Значение, .totalFx — сверено с книгой) за каждую, считает только СВОЮ долю пула",
    source: "Дар Нургл (Cancerous Healing)",
    reader: "module/rules/cancerous-healing.mjs, module/apps/cancerous-healing.mjs (promptConsent/applyCancerousHealingEffect/applyCancerousHealingFromButton/useCancerousHealing/syncCancerousHealingPenalty — читает флаг cancerousHealingAblative, не весь system.wounds.ablative), module/sheets/attack-dialog.mjs (showAttackDialogNoWeapon, techDef.hitSectionHtml), module/hooks.mjs (делегированный клик .ch-apply-touch-btn), хук updateActor в warhammer-dbc.mjs пересинхронизирует штраф и долю"
  },
  "gift.nurgle.castOutOfDeath": {
    label: "Не может умереть от Критического Эффекта (эффект применяется в остальном, кроме варп-оружия) — кнопка «Констатировать смерть» заменяется строкой. Раны сами регенерируют к −7 (если были ниже) через 7 игровых часов — тикает по «Календарю» (updateWorldTime)",
    source: "Дар Нургл (Cast Out of Death)",
    reader: "module/rules/cast-out-of-death.mjs planCastOutOfDeathRegen()/scheduleCastOutOfDeathRegen() — combat/damage.mjs (дедлайн+блок кнопки смерти), hooks.mjs::updateWorldTime (тик регенерации)"
  },
  "gift.nurgle.countenanceOfNurgle": {
    label: "+20/+30 социальные тесты (больные/отбросы общества ⇄ смертные последователи) и −10 с элитой механизированы тремя записями kind:\"testMod\" на этом же предмете. Общий остаток четырёх Даров «Лик <Бога>» (wdbc-1rno) реализован ОБЩИМ модулем module/rules/countenance-of-gods.mjs: свободное действие −1 Очко Бесчестия → рейтинг Страха 3 (флаг + чат-карточка, тот же уровень автоматизации, что Dread Wail). «Демоны Нургла ниже Герольда признают авторитет при Inf 30+» — ЧЕСТНО НЕ механизировано: Командование в системе не гейтит НИКОГО по готовности слушать конкретного командира, обходить нечего.",
    source: "Дар Нургл (Countenance of Nurgle)",
    reader: "module/rules/countenance-of-gods.mjs (buildCountenanceFearFlag/COUNTENANCE_INFO), packs-src Countenance_of_Nurgle (entry countenanceOfGods-nurgle-fear) — исполняется module/apps/item-script.mjs::executeItemCode"
  },
  "gift.nurgle.fatalism": {
    label: "Аура Cor.b м: игнорирование чужих психосил дисциплины Прорицания (тест Сопротивления не открывается вовсе). «Прочие силы, манипулирующие судьбой» вне дисциплины Прорицания и «сознательно исключённые из ауры» — не распознаются программно, нет машиночитаемого признака",
    source: "Дар Нургл (Fatalism)",
    reader: "module/rules/fatalism.mjs fatalismBlocksPower()/fatalismProtects() — hooks.mjs (гейт перед открытием кнопки «Тест Сопротивления» психосилы, sheets/tabs/psychic.mjs)"
  },
  "gift.nurgle.gazeOfInevitability": {
    label: "Реализована половина «сфокусированного взора» (wdbc-1rno): запись kind:\"script\" ценой 2 ОД (полное действие) на этом же Даре — цель берётся штатным таргетингом, проверяется, что она ВИДИТ глаза чемпиона (дальность + сектор обзора токена, rules/vision-target.mjs — то же геометрическое приближение без стен и темноты, что у Иконы Богохульства), кидается тест W−30, провал обнуляет все Реакции цели (и универсальные, и «только на Избегание»). НЕ реализована ПАССИВНАЯ половина: «все, видящие глаза чемпиона, комбинируют Избегание с W−10 или теряют все Реакции» — это второй тест ВНУТРИ чужого Избегания на каждую попытку, то есть крюк в общем конвейере защиты (combat/defense.mjs, evasion-pool.mjs), а не кнопка; отдельная работа",
    source: "Дар Нургл (Gaze of Inevitability)",
    reader: "packs-src/mutations/Дары_Богов/Нургл/Gaze_of_Inevitability…json, запись kind:\"script\" (id gazeOfInevitability-focus, capabilityCostPool \"action\" ×2) — исполняется module/apps/item-script.mjs::executeItemCode, цена списывается module/combat/capability-cost.mjs, всплывает на панели «ВОЗМОЖНОСТИ СЕЙЧАС» (rules/item-rules.mjs пускает туда script с ценой)"
  },
  "gift.nurgle.heraldOfHumility": {
    label: "−10 на все встречные тесты врагам в радиусе ½Cor(окр.▲)м механизировано (kind:\"aura\", auraAffects:\"enemies\" → клонирует Черту-шаблон «Aura of Humility», modScope:\"opposed\" −10). НЕ смоделировано: эскалация до −30 конкретно на тесты социальных требований сдаться/подчиниться (нет разреза встречных тестов по цели требования) и иммунитет Тзинчитов (иммунитет ауры завязан на имя Черты/Таланта у цели, а не на Покровительство — у Тзинчитов нет общей опознавательной Черты)",
    source: "Дар Нургл (Herald of Humility)",
    reader: "module/apps/mechanics.mjs::syncAuraFlag + module/regions/auras.mjs (kind:\"aura\" клонирует packs-src/traits/Aura_of_Humility на врагов в радиусе; kind:\"testMod\" modScope:\"opposed\" value:-10 внутри неё читается module/rules/item-rules.mjs как обычный живой модификатор встречного теста); auraRadius:\"ceil(corv/2)\" — module/rules/mech-formula.mjs (новый ключ formulas «corv», сырое значение Порчи)"
  },
  "gift.nurgle.iconoclast": {
    label: "Реализовано (wdbc-1rno) записью kind:\"script\" на этом же предмете: кнопка «▶ Запустить» на листе Дара спрашивает качество уничтоженного произведения шкалой книги (+30…−30), сама кидает тест Cor±X и при Успехе поднимает Очко Бесчестия в пуле. Сам факт уничтожения предмета искусства движку неизвестен (событие за столом) — кнопка начинается с момента, когда оно уже случилось; выбор модификатора по качеству книга прямо отдаёт МИ. Записи kind:\"script\" без цены и без частоты намеренно не всплывают на панель «ВОЗМОЖНОСТИ СЕЙЧАС» (rules/item-rules.mjs) — у этого Дара книга не даёт ни того, ни другого",
    source: "Дар Нургл (Iconoclast)",
    reader: "packs-src/mutations/Дары_Богов/Нургл/Iconoclast___Иконокласт_dsPYJTttPRnf2c8e.json, запись kind:\"script\" (id iconoclast-script) — исполняется module/apps/item-script.mjs::executeItemCode"
  },
  "gift.nurgle.irradiated": {
    label: "Реализовано (wdbc-1rno): в начале Хода каждой жертвы в 3 м от носителя проверяется пробитие по расчёту книги (core.json, Пробитие Брони: AP удваивается, T.b игнорируется): Cor.b НОСИТЕЛЯ против AP торса жертвы ×2, остаток > 0 — тогда это обычное попадание Rad (X) книги, 1d10 урона в T без теста (module/combat/radiation.mjs::applyRadHit — иммунитет, Чёрная Мантия и счёт «10+ за бой» с тестом T+0 после боя общие с радиевым оружием); Состояние «Радиация» аура не копит. Ран это попадание не наносит: книга даёт Cor.b только «в расчёте пробития брони». Техника и Орда (нет урона в T) под ауру не попадают. Несколько носителей рядом бьют независимо. Иммунитет самого носителя — записью kind:\"condition\" condMode:\"immunity\" на этом же Даре, её уважает любой путь наложения Состояния. НЕ смоделировано: «вкусивший плоти или крови чемпиона получает неуязвимость к радиации на 7 дней» — поедание чужой плоти событием движка не является",
    source: "Дар Нургл (Irradiated)",
    reader: "module/combat/irradiated.mjs::processIrradiatedTurnStart (такт начала Хода жертвы — module/hooks.mjs::updateCombat, та же геометрия tokensWithinRadius, что у Стервятника); арифметика пробития — radAuraBreach (чистая); иммунитет носителя — packs-src/mutations/Дары_Богов/Нургл/Irradiated…json, запись id irradiated-immunity, читается module/rules/condition-guards.mjs::isImmuneToCondition"
  },
  "gift.nurgle.knightOfNurgle": {
    label: "Реализовано (wdbc-1rno): готовый Ритуал «Призыв Связанного Скакуна (Нургл)» — простым 5-минутным ритуалом без теста призывает Паланкин Нургла из Бестиария сразу Миньоном без слота, с реальным тикающим сроком дестабилизации, который стоит, пока чемпион верхом. Владычество против СВОЕГО скакуна — автопобеда без теста. Второй Ритуал того же Дара вселяет демона в уже имеющегося скакуна/технику чемпиона: фиксированные +7 Ран (живой скакун) или +7 Структуры (техника) и книжная гарантия «автоматически проходит тесты на Трудный Ландшафт» — module/combat/mount.mjs::showMountTerrainDialog при этом флаге не открывает диалог и не кидает тест вовсе (не «авто-Успех сверху», а книжное «проходит»). НЕ реализовано: форма «Вселение» отдельно от «Истинной Формы» (намеренно, см. Кхорн); освобождение демона из скакуна/техники — книга не описывает его явно для этого Дара.",
    source: "Дар Нургл (Knight of Nurgle)",
    reader: "packs-src/mutations/Дары_Богов/Нургл/Knight_of_Nurgle___Рыцарь_Нургла_ax9ZWnfXuFYOgXnK.json (entries knightOfNurgle-ritual/-ritual-mount) + packs-src/rituals/Архетипа/Summon_the_Bound_Mount___Призыв_Связанно_KnightNurgleR2bx.json + Bind_the_Mount_into_a_Vehicle___Вселение_KnightNuMountS2b.json; module/apps/demon-mount.mjs::bindDemonMount (+7 Ран/Структуры, autoTerrain), module/rules/mount.mjs::mountAutoTerrain, module/combat/mount.mjs::showMountTerrainDialog"
  },
  "gift.nurgle.maggotParasite": {
    label: "ПЕРЕОЦЕНКА (wdbc-ux8a, 15.09.2026): раньше числилась целиком блокированной — «нет ни одного прецедента переноса сознания между Actor-документами». Прецедент появился (module/rules/actor-control.mjs + module/apps/actor-control.mjs, построен под Volunteer Actor) — часть находки реализована. Кнопка на предмете (module/apps/maggot-parasite.mjs::becomeParasiteHost, шаблон mutation.hbs) — разовое превращение S/T/A→10, Раны.max→7 (module/rules/maggot-parasite.mjs::parasiteHostUpdate, прямая правка редактируемой базы характеристик/Ран — в Конструкторе нет операции «установить абсолютное значение» для характеристик, только add/subtract). Размер(−2) — БЕЗ кода: тот же Mechanics-приём, что у Servoskull (kind:\"trait\", sourceUuid на компендиумный Size(X), rating:-2), запись живёт прямо на предмете «Опарыш-Паразит» в pack JSON. При смерти хоста (крит-эффект утверждает смерть, combat/damage.mjs::textAssertsDeath) — кнопка «Опарыш выскакивает» вместо «Констатировать смерть» (тот же приём слота, что уже даёт Volunteer Actor/Поцелуй Мимика, но гейт по capability ЖЕРТВЫ, не атакующего). Захват новой цели (game.user.targets, module/apps/maggot-parasite.mjs::captureNewHost) — ПОЛНАЯ миграция: предмет Дара физически переносится (createEmbeddedDocuments/deleteEmbeddedDocuments), Foundry-владение — через уже готовый relay (apps/actor-control.mjs), активный лист игрока (game.user.character) — Foundry v13 подтверждено: это поле НЕ GM-only (в отличие от Actor.ownership) — сам игрок-носитель или ГМ меняют прямым вызовом, relay не нужен. Старое тело не умирает мгновенно — 7ч worldTime-таймер (тот же такт, что Cast Out of Death/хирургия мононити), затем автоматическая смерть (setDeceased). ДОРАБОТАНО (wdbc-ux8a, второй заход, полный текст Трейта Parasite от пользователя): захват теперь идёт ЧЕРЕЗ общий механизм module/apps/parasite-trait.mjs (контакт/длительность/срыв — Состояние parasiticContact, кнопка «Опарыш выскакивает» в damage.mjs теперь начинает контакт, не мгновенный захват), captureNewHost вызывается из completeInfection по достижении счётчика 0. «Смертоносное Природное Оружие (Cor.b)» — РЕАЛИЗОВАНО: новое свойство оружия module/constants/weapon-properties.mjs::deadlyNaturalCorB (живой +Cor.b И к урону, И к Пробитию — module/combat/attack.mjs, тот же слот, что уже даёт Tainted урону, отдельный флаг), выдано новым природным оружием «Parasitic Bite/Паразитический Укус» (kind:\"integralAttack\", packs-src/weapons/Интегральные_атаки) — числа атаки (WS-тест, 1d10 Rending, вплотную) НЕ из книги (в тексте их нет), выбраны по аналогии с другими природными атаками сессии (Devourer/Tail), решение пользователя. «Не может быть выцелен Избирательной атакой» — РЕАЛИЗОВАНО: module/sheets/attack-dialog.mjs жёстко убирает все опции прицела у цели с этой capability (первый гейт по ЦЕЛИ, не по оружию, в этом файле).",
    source: "Дар Нургл (Maggot Parasite)",
    reader: "module/rules/maggot-parasite.mjs (parasiteHostUpdate/scheduleAbandonedHostDeath/isAbandonedHostDeathReady), module/apps/maggot-parasite.mjs (becomeParasiteHost/captureNewHost/checkAbandonedHostDeath), module/apps/parasite-trait.mjs (beginParasiticContact/completeInfection — маршрутизация сюда), module/combat/damage.mjs (кнопка), module/sheets/attack-dialog.mjs (иммунитет к Избирательной), module/combat/attack.mjs (deadlyNaturalCorB), module/rules/actor-control.mjs + module/apps/actor-control.mjs (владение/relay)"
  },
  "gift.nurgle.nurglingInfestation": {
    label: "Механизирован СЧЁТ (wdbc-1rno): пропущенный удар по носителю сам кидает количество Нурглингов по порогам книги (1 при уроне 1-2, 1d5 при 3+, 1d10 при 7+) и объявляет его карточкой в тот же момент, когда непоглощённый урон посчитан. НЕ смоделирована САМА ВЫСТАВКА токенов: «призыва существа вне слотов Миньонов» в системе нет вовсе (слоты считаются по Талантам-источникам, module/apps/minion-creator.mjs — отдельная архитектура), Нурглинги уже лежат готовыми NPC в Бестиарии и ставятся МИ вручную. Лимита «раз за бой» книга не даёт — Дар и задуман как нарастающий ком",
    source: "Дар Нургл (Nurgling Infestation)",
    reader: "module/combat/nurgling-infestation.mjs::processNurglingInfestation — врезка в module/combat/damage.mjs::applyDamageToActor сразу за maybeGrantEnjoymentPain (тот же момент «непоглощённый урон известен»); формула порогов — nurglingCountFormula (чистая)"
  },
  "gift.nurgle.perfectHost": {
    label: "Из четырёх обещаний книги механизировано одно — единственное, у которого в системе есть что запрещать (wdbc-1rno): кнопка «снять болезнь» (✕ в списке БОЛЕЗНИ) отказывает носителю с объяснением, «не может быть вылечен». Три остальных опираются на то, чего в системе нет, и остаются честным текстом Дара: «не страдает от симптомов» — симптомы Болезни это свободная строка (module/data/item/disease.mjs), движок их не применяет, гасить нечего; «может заражаться болезнями, не действующими на его вид» — проверки видовой применимости нет вовсе, снимать нечего; «все болезни делят векторы» — векторы тоже текст, и заражение других персонажей движок не моделирует",
    source: "Дар Нургл (Perfect Host)",
    reader: "module/rules/perfect-host.mjs (константа ключа + разбор, почему остальные три половины нечем читать) — гейт стоит в module/sheets/tabs/diseases.mjs::activateDiseaseListeners на .disease-remove-btn"
  },
  "gift.nurgle.plagueShepherd": {
    label: "Команда/Брифинг: подчинённые с patronGod:\"nurgle\" (кому вообще доходят Команды) дополнительно получают Успехи аблативных Ран, не складывая с прошлой командой. Сам+все подчинённые заражены → Короткая/Детальная Команда РЕАЛЬНО списывают меньше ОД (module/combat/action-economy.mjs): Полудействие→Свободное, Полное→Полудействие; попутно Короткая/Детальная Команда вообще стали списывать ОД у отдающего (раньше не списывали ни у кого)",
    source: "Дар Нургл (Plague Shepherd)",
    reader: "module/rules/plague-shepherd.mjs (plagueShepherdGrant/plagueShepherdFreeCommandActive/isInfected), module/sheets/squad-sheet.mjs (_commandApCost/_commandReachableMemberDocs, _executeCommand списывает spendActionPoints ДО броска, context.shortApGate/detailApGate/plagueShepherdFreeCommand в _prepareContext), templates/actor/squad-sheet.hbs (гейт кнопок + заголовки панелей)"
  },
  "gift.nurgle.prophetOfGallerpox": {
    label: "РЕАЛИЗОВАНО ЧАСТИЧНО (15.09.2026, wdbc-1rno.1): полное действие «заразить машину» — кнопка на предмете, помечает Vehicle/Ship-актора system.gallerpoxInfected=true (нет отдельной сущности «подсистема корабля» — заражение живёт на самом акторе целиком). Пока флаг стоит, все не-Нурглиты на ТЕКУЩЕЙ СЦЕНЕ этого актора получают −30 к единственному реальному «тесту против яда» в системе — сопротивлению свойству оружия Toxic (module/rules/prophet-of-gallerpox.mjs, module/rules/sources.mjs::prophetOfGallerpox, scope \"poison\" в resolve-test.mjs). Честная цена приближения: «зона обслуживания машины» = «вся сцена этого актора» (не геометрический радиус — книга и не даёт формулы), снимается заражение вручную (нет своей команды «изгнать» ни у Дара, ни у системы). НЕ реализовано: штраф против БОЛЕЗНЕЙ (в системе вообще нет теста на сопротивление disease — type:\"disease\" это статичные данные без броска); удалённое вкл/выкл заражённой машины на расстоянии до 7км (у «включена/выключена» машина нет ни одного игрового последствия нигде в системе — km между сценами тоже нигде не считаются).",
    source: "Дар Нургл (Prophet of Gallerpox)",
    reader: "module/rules/prophet-of-gallerpox.mjs (isGallerpoxInfectedMachine/gallerpoxPoisonPenaltyApplies/actorsOnSameScene/gallerpoxPoisonPenaltyActive), module/rules/sources.mjs (registerRuleSource(\"prophetOfGallerpox\")), module/rules/resolve-test.mjs (scope \"poison\" в effectAppliesTo), module/hooks.mjs (_applyWeaponPropEffect — poisonTest: condition===\"poisoned\"), module/data/actor/vehicle.mjs и ship.mjs (system.gallerpoxInfected), пак-предмет: кнопка kind:\"script\" \"prophetOfGallerpox-infect\""
  },
  "gift.nurgle.shieldOfSloth": {
    label: "Реализовано полностью (wdbc-1rno): Ход, законченный с непотраченным полудействием (≥ 1 ОД), выдаёт не перегружающийся чародейский щит-дефлектор 1-77 до начала своего следующего Хода; Ход без единого потраченного ОД — 1-99. Щит катится штатным конвейером урона. НЕ смоделировано: сложение с другими щитами — _rollActiveShield берёт только самый мощный активный (ограничение конвейера, та же честная граница, что у Preservation/Защиты)",
    source: "Дар Нургл (Shield of Sloth)",
    reader: "module/combat/turn-state-shield.mjs::processTurnStateShieldsTurnEnd (выдача на конце Хода) / clearTurnStateShields (снятие на начале следующего Хода и на deleteCombat), оба такта — module/hooks.mjs::updateCombat; сам бросок щита — module/combat/damage.mjs::_rollActiveShield (выданный Item type:\"forcefield\", overloadThreshold 0)"
  },
  "gift.nurgle.theEqualizer": {
    label: "РЕАЛИЗОВАНО ПОЛНОСТЬЮ (15.09.2026, wdbc-1rno.1): атакующий с более высокой базовой Характеристикой перебрасывает Успехи — kind:\"reroll\", rerollWho:\"opponent\" на самой записи, module/rules/item-rules.mjs::opposedTargetRerollRules. Обе половины книги теперь покрыты: (1) атака — принудительное применение в sheets/attack/dialog.mjs (было и раньше); (2) противник как ИНИЦИАТОР встречного теста — принудительное применение теперь есть и в общем диалоге Навыка/Характеристики (sheets/actor-sheet.mjs::_runTest, гейт kind===\"opposed\"/\"opposedSafe\"). Прежний вердикт «Вид теста известен слишком поздно» оказался НЕВЕРНЫМ при перепроверке: ctx.targetActor уже был доступен до выбора кубика — реальным недостающим звеном была не архитектура сбора контекста, а отсутствие точки принудительного применения who:\"opponent\" вне attack-dialog.mjs (общий ruleRerollsHtml намеренно фильтрует такие перебросы из галочек диалога).",
    source: "Дар Нургл (The Equalizer)",
    reader: "module/rules/item-rules.mjs::opposedTargetRerollRules, module/rules/sources.mjs (registerRuleSource(\"opposedTarget\")), module/sheets/attack/dialog.mjs (форсировка на атаке), module/sheets/actor-sheet.mjs::_runTest (форсировка на встречном тесте Навыка/Характеристики)"
  },
  "gift.nurgle.touchOfEntropy": {
    label: "Первая половина реализована (wdbc-1rno): безоружные и природные атаки носителя (предметы с флагом integralAttack — им заведены и Кулак/Пинок, и Хвост/Клыки) съедают ½Cor.b (окр.▲) AP места попадания ДО расчёта поглощения, то есть облегчают ЭТО же попадание; потеря стойкая, копится в тот же system.armorCorrosion, что чинит кнопка ремонта («исправляется сменой ремонта без теста» — дословно она). Остаток рейтинга сверх наличного AP пропадает: превращать его в урон, как делает Разъедающее, книга здесь не разрешает — потому это и НЕ свойство Corrosive, хотя выглядит как оно (у Corrosive ещё и срок другой: он применяется ПОСЛЕ поглощения). НЕ смоделирована вторая половина альтернативы: «−1 Качество оружия, которым его успешно парировали» — Парирование не проходит через конвейер урона вовсе (встречный тест без попадания, combat/defense.mjs), и повесить туда порчу чужого предмета негде без отдельного крюка «чем именно парировали»",
    source: "Дар Нургл (Touch of Entropy)",
    reader: "module/combat/touch-of-entropy.mjs (чистые: touchOfEntropyRating/attackEntropyRating/entropyArmourLoss) — рейтинг считается в module/combat/attack.mjs (там известны атакующий и оружие), едет через data-entropy карточки атаки (combat/attack-card.mjs → module/hooks.mjs) и применяется в module/combat/damage.mjs сразу за resolveArmorAbsorptionAP, до Рун/Укрытия/Пробития"
  },
  "gift.nurgle.unseenBeggar": {
    label: "Механизировано ПРЕДУСЛОВИЕ (wdbc-1rno): цена в полудействие (1 ОД) у этой записи была заведена данными и раньше — кнопка «Потратить» на панели «ВОЗМОЖНОСТИ СЕЙЧАС»; теперь она ещё и отказывает, если надето хоть что-то Качеством лучше Poor.Q, называя виновников поимённо, и делает это ДО списания — иначе полудействие сгорало бы впустую. «Снаряжение» — надетое (system.equipped) среди типов с Качеством: armor/weapon/gear/forcefield; вживлённые импланты намеренно не считаются (книга говорит «носит», а имплант полудействием не снять), ненадетое в рюкзаке — тоже. НЕ смоделирована сама иллюзия «ещё один нищий, не стоящий внимания»: это поведение наблюдателей, а не состояние актора (тот же уровень, что у Иконы Богохульства), и снятие чар вторым полудействием отдельной кнопкой не заведено",
    source: "Дар Нургл (Unseen Beggar)",
    reader: "module/rules/unseen-beggar.mjs::betterThanPoorEquipped — его зовёт module/sheets/actor-sheet.mjs в обработчике траты Возможности (предусловие, виновники поимённо), рядом со спец-случаем Локуса Фанатизма; сама цена — module/combat/capability-cost.mjs (capabilityCostPool \"action\")"
  },
  "gift.nurgle.vulture": {
    label: "Реализовано (wdbc-1rno): три и более тела с Ранами −5 и ниже в радиусе 7 м в начале своего Хода дают одно ВРЕМЕННОЕ Очко Бесчестия (rules/temp-infamy.mjs, отдельно от общего пула), сгорающее в начале следующего Хода, если не потрачено. НЕ смоделировано: «свежие трупы» отдельной сущностью — понятия «смерть» в системе нет вовсе (разбор в шапке combat/deadly-effectiveness.mjs), на практике труп на сцене это токен с глубоко отрицательными Ранами и порог проходит; оговорка «но не от эффектов, что уничтожают тела или головы» — решение стола",
    source: "Дар Нургл (Vulture)",
    reader: "module/combat/vulture.mjs::processVultureTurnStart (такт начала Хода — module/hooks.mjs::updateCombat); порог «−5 Ран и ниже» = system.wounds.critical ≥ 5 (rules/wound-tier.mjs), радиус — rules/aoe-target.mjs::tokensWithinRadius, валюта — rules/temp-infamy.mjs (второй потребитель примитива, первым был Глас Божий)"
  },
  "gift.nurgle.weepingRot": {
    label: "Реализовано полностью (wdbc-1rno) четырьмя записями weaponPropertyImmunity.{flame,crippling,corrosive,toxic} (module/combat/weapon-properties.mjs::hasWeaponPropertyImmunity) — «яды через раны» = свойство Toxic, добавлено этой находкой. Сам ключ gift.nurgle.weepingRot остаётся пустой заглушкой-«зонтиком» без своего читателя — вся механика уже доставлена другими ключами, читать нечего. Нюанс «снаряжение всё равно страдает от Corrosive» не автоматизирован (считается по актору целиком, не отдельно предмет/носитель).",
    source: "Дар Нургл (Weeping Rot)",
    reader: "ЧЕРЕЗ ЗАПИСИ (справка Аудита 04.12.2026): механика — отдельными записями Конструктора на том же предмете, см. label. "
  },
  "gift.slaanesh.avatarOfGreed": {
    label: "Переброс атаки механизирован отдельной записью kind:\"reroll\" (rerollScope:all, rerollWho:self, БЕЗ цены) на этом же предмете — бесплатная галочка «Снаряжение лучше (решает ГМ)» в диалоге броска атаки, доступная всегда; книжное условие «цель экипирована лучше» не распознаётся автоматически, применимость решает игрок/ГМ, тот же принцип, что у остальных testMod-галочек. ПРОВЕРЕНО ЗАНОВО (13.09.2026, повторно 16.09.2026): в системе нет числового «рейтинга снаряжения» ни у одного актора — гасить нечего, условие целиком остаётся на суждение стола; по прямой просьбе пользователя (16.09.2026) подпись кнопки сокращена до «Снаряжение лучше».",
    source: "Дар Слаанеш (Avatar of Greed)",
    reader: "ЧЕРЕЗ ЗАПИСИ (справка Аудита 04.12.2026): механика — отдельными записями Конструктора на том же предмете, см. label. "
  },
  "gift.slaanesh.blackEyes": {
    label: "РЕАЛИЗОВАНО (16.09.2026, wdbc-1rno.1 + wdbc-1rno.5): +½Cor(окр.▲) Внимательность механизировано отдельной записью kind:\"testMod\" (modValueMode:formula, wdbc-1rno) на этом же предмете, тот же навык, что Cyclops. Из трёх пороговых бонусов Cor 40+/60+/80+ реализованы ВТОРОЙ и ТРЕТИЙ: при Cor 60+ штрафы «Слабый свет»/«Дым / туман»/«Тьма» в диалоге атаки АТАКУЮЩЕГО реально гасятся (module/rules/black-eyes.mjs::hasBlackEyesDarknessImmunity, подключено в module/sheets/attack/mods.mjs) — перепроверка 16.09.2026 нашла, что эти штрафы, в отличие от старого вывода 13.09.2026 («штрафа в конвейере атаки нет»), РЕАЛЬНО существуют как галочки диалога (attack/mods.mjs:44-48), просто без механизма гашения (immuneFlag) — тот же паттерн, что уже есть у «Цель Врасплох», применён здесь к атакующему. При Cor 80+ Полу-Прицеливание бесплатно, если актор видит выбранную цель (module/rules/aiming.mjs::blackEyesFreeHalfAim, читает isBlackEyesItem отсюда; combat/aiming-action.mjs::aimApCost применяет цену в HUD-кнопке «Полу-прицеливание») — реализовано вместе с реворком Прицеливания (wdbc-1rno.5): Прицеливание раньше не списывало ОД вообще ни для одного актора, это признано багом основного конвейера, не «нечего реализовывать». «Колдовской морок/психосилы Иллюзий» из той же строки книги остаются честным остатком — отдельного числового штрафа от иллюзий на попадание в системе нет нигде (module/rules/illusion-detection.mjs — только про засечение Пси-чутьём, не про BS). Cor 40+ (ИК/УФ-зрение) — честный остаток, механики спектра зрения нет вообще ни у одного предмета.",
    source: "Дар Слаанеш (Black Eyes)",
    reader: "module/rules/black-eyes.mjs (isBlackEyesItem/hasBlackEyesDarknessImmunity), module/sheets/attack/mods.mjs (гашение visionPenalty-галочек), module/rules/aiming.mjs (blackEyesFreeHalfAim), module/combat/aiming-action.mjs (aimApCost/aimMenuItems)"
  },
  "gift.slaanesh.confessorOfDesires": {
    label: "Реализовано (wdbc-1rno) записью kind:\"script\" на этом же предмете: кнопка «▶ Запустить» катает за таргетнутую цель тест W-60, при успехе честно ставит цели 6-дневный иммунитет (worldTime-флаг), при провале — только чат-заметка (сам факт вопроса о желаниях — реплика за столом)",
    source: "Дар Слаанеш (Confessor of Desires)",
    reader: "packs-src/mutations/Дары_Богов/Слаанеш/Confessor_of_Desires___Исповедник_Желани_NINdxH8ZJnJ95Cqh.json (entry confessorOfDesires-ask) — исполняется module/apps/item-script.mjs::executeItemCode"
  },
  "gift.slaanesh.countenanceOfSlaanesh": {
    label: "Базовый +10 ко всем социальным тестам и доп. +30 с последователями Слаанеш механизированы двумя записями kind:\"testMod\" на этом же предмете (тот же приём галочки-выбора, что у Кхорна/Нургла — распознавания цели нет, игрок сам решает применимость). Общий остаток четырёх Даров «Лик <Бога>» (wdbc-1rno) реализован ОБЩИМ модулем module/rules/countenance-of-gods.mjs: свободное действие −1 Очко Бесчестия → рейтинг Страха 3 (флаг + чат-карточка — у Слаанеш особая реакция Кхорнитов другая: впадают в Ярость вместо переброса Успехов). «Демоны Слаанеш ниже Герольда признают авторитет при Inf 30+» — ЧЕСТНО НЕ механизировано, тот же вывод, что у остальных трёх Даров.",
    source: "Дар Слаанеш (Countenance of Slaanesh)",
    reader: "module/rules/countenance-of-gods.mjs (buildCountenanceFearFlag/COUNTENANCE_INFO), packs-src Countenance_of_Slaanesh (entries countenanceOfSlaanesh-social30, countenanceOfGods-slaanesh-fear) — script исполняется module/apps/item-script.mjs::executeItemCode"
  },
  "gift.slaanesh.cuttingWords": {
    label: "Реализовано (wdbc-1rno) записью kind:\"script\" на этом же предмете: кнопка спрашивает число Успехов только что выигранного теста социального взаимодействия (шкалой книги 0…5+, честное самоподтверждение — какой именно это был тест, движку не проверить) и катает 1d5+Успехи непоглощаемого урона в торс таргетнутому проигравшему",
    source: "Дар Слаанеш (Cutting Words)",
    reader: "packs-src/mutations/Дары_Богов/Слаанеш/Cutting_Words___Острые_Слова_EGIB4g3mXfBrznpf.json (entry cuttingWords-strike) — исполняется module/apps/item-script.mjs::executeItemCode"
  },
  "gift.slaanesh.danceOfDeception": {
    label: "Окно Состязания «Финт» предлагает Acrobatics(A)+0 и, если заведена специализация Trade(Танцор), Trade(A)+20 вместо WS+0; галочка «потратить Очко Бесчестия — свободное действие» (Состязания не списывают ОД программно вовсе ни для одной техники — это решение стола, механизирована только цена)",
    source: "Дар Слаанеш (Dance of Deception)",
    reader: "module/rules/dance-of-deception.mjs danceOfDeceptionFeintOptions() — combat/techniques.mjs (_showContestDialog, гейт по techDef.label===\"Финт\")"
  },
  "gift.slaanesh.danceOfLife": {
    label: "Базовая стоимость снятия попадания из пула неизрасходованных Успехов Уклонения (стр. 12) для этого актора −1 (2→1), module/combat/evasion-pool.mjs::poolHitCost — точечное расширение уже существующего примитива, не новый. НЕ смоделировано: «сохраняет неизрасходованные Успехи до начала СВОЕГО следующего Хода» (пул живёт только до конца Хода атакующего, не до начала следующего Хода защищающегося) и «тратит их на попадания ДРУГИХ персонажей» (пул привязан к конкретному атакующему, не общий на актора) — оба потребовали бы сделать пул актёр-общим и завязанным на Ход владельца, а не атакующего, отдельная архитектурная правка.",
    source: "Дар Слаанеш (Dance of Life)",
    reader: "module/combat/evasion-pool.mjs::poolHitCost/poolAffordableHits — читает capabilityKey gift.slaanesh.danceOfLife через hasRuleFlag"
  },
  "gift.slaanesh.darkMuse": {
    label: "Крафт-часть смоделирована (wdbc-1rno): именованный ассистент (assistantId) с этим Даром даёт +30 вместо +10 за себя (module/rules/craft-advantage.mjs::darkMuseAssistBonus, читает module/apps/craft-workshop.mjs::_rollShift) — «отклонение результата от замысла автора» не отражено численно, текстовая оговорка. Общее «+20 вместо +10» ВНЕ Крафта (обычный ассистент диалога Навыка, module/rules/assists.mjs) — НЕ смоделировано, отдельная точка интеграции.",
    source: "Дар Слаанеш (Dark Muse)",
    reader: "module/rules/craft-advantage.mjs::darkMuseAssistBonus, module/apps/craft-workshop.mjs"
  },
  "gift.slaanesh.eaterOfPain": {
    label: "Крит.Эффект в Cor.b м от носителя — кнопка «бросок 1d10+1» в карточке крита; при успехе выбор преимущества (Усталость/Раны/Характеристики). Пытка (только через Талант «Искусная Пытка» — единственное кодифицированное действие Пытки в системе) — то же преимущество, дайсов ×margin («за каждый Успех»)",
    source: "Дар Слаанеш (Eater of Pain)",
    reader: "module/rules/eater-of-pain.mjs — combat/damage.mjs (кнопка у крита), apps/torture.mjs (успешная Искусная Пытка), hooks.mjs (клики)"
  },
  "gift.slaanesh.egomania": {
    label: "Автопобеда во встречном тесте социального Навыка (apt2:\"social\") — и как инициатор, и как отвечающий, проверено с обеих сторон. «Может получать преимущества Командования, нарушая приказы» — уже верно без правки: rules/command.mjs не гейтит подчинённого по «следованию цели командира» вовсе, гасить нечего",
    source: "Дар Слаанеш (Egomania)",
    reader: "module/rules/egomania.mjs egomaniaOverrideResult() — rules/kind-outcome.mjs (NPC-автоброс), sheets/actor-sheet.mjs::_maybePostOpposedComparison (игрок vs игрок)"
  },
  "gift.slaanesh.enchantingVoice": {
    label: "+½Cor(окр.▲) социальные тесты механизировано отдельной записью kind:\"testMod\" (modValueMode:formula) на этом же предмете — «не встречные, не против Кхорнитов» оставлено подписью галочки (игрок сам решает, применимо ли, тот же принцип, что у остальных testMod). Capability покрывает ТОЛЬКО остаток: отказ от бонуса до след. Хода даёт бесплатную Короткую/Детальную Команду (не на Кхорнитов) — не смоделирован",
    source: "Дар Слаанеш (Enchanting Voice)",
    reader: "packs-src/mutations/Дары_Богов/Слаанеш/Enchanting_Voice..., kind:\"testMod\""
  },
  "gift.slaanesh.everYouthful": {
    label: "Негативные эффекты дисциплины Биомантия против носителя — та же кнопка «Запросить тест Сопротивления» (sheets/tabs/psychic.mjs), что и у Фатализма, не открывается вовсе. «Не стареет» (в системе нет возраста), «иммунитет к болезням» (нет броска на заражение) и «к мутагенным эффектам» (Мутации/Дары раздаются только ручной кнопкой) — честно не распознаются программно, нечего блокировать",
    source: "Дар Слаанеш (Ever-Youthful)",
    reader: "module/rules/ever-youthful.mjs everYouthfulBlocksPower() — hooks.mjs (гейт перед открытием кнопки «Тест Сопротивления»)"
  },
  "gift.slaanesh.eyeOfEnvy": {
    label: "Атака против цели с более высокой базовой Характеристикой — 1 Очко Бесчестия (теряется по завершении атаки, если не потрачено). Встречный тест — та же книжная строка, но другой путь (диалог Навыка/Характеристики), НЕ смоделирован в этот заход",
    source: "Дар Слаанеш (Eye of Envy)",
    reader: "module/rules/eye-of-envy.mjs withEyeOfEnvy() — sheets/attack/dialog.mjs (оборачивает _executeAttackRoll)"
  },
  "gift.slaanesh.hermaphrodite": {
    label: "+30 Очарование механизировано отдельной записью kind:\"testMod\" (skillKey:charm) на этом же предмете. ПРОВЕРЕНО ЗАНОВО (13.09.2026, повторно 16.09.2026): остаток — «доступ к обычно иммунным целям» и «возврат утраченного либидо» — гасить программно нечего: в системе НЕТ иммунитета к соблазнению у Механикум/Астартес вообще (races.mjs не кодирует такую механику, Очарование против них уже работает как против любого другого), и нет счётчика/состояния «либидо потеряно» ни у одного актора. Обе половины книги обещают снять ограничение, которого движок и так не накладывает — тот же класс находки, что Ever-Youthful/Omniglot этого же тикета. Перепроверка 16.09.2026 на новых примитивах сессии — ничего не меняют.",
    source: "Дар Слаанеш (Hermaphrodite)",
    reader: "ЧЕРЕЗ ЗАПИСИ (справка Аудита 04.12.2026): механика — отдельными записями Конструктора на том же предмете, см. label. "
  },
  "gift.slaanesh.immortalBeauty": {
    label: "РЕАЛИЗОВАНО (17.09.2026, wdbc-1rno.6): Трейт Regeneration(1) механизирован записью kind:\"trait\" с when.anyOf — тяжело/критически ранен (woundTier:[\"heavy\",\"dying\"]) ИЛИ лишился части тела (condition: lostHands/lostArms/lostFeet/lostLegs/lostEyes, реестр Состояний потери конечностей той же миграции). Лёгкое ранение — чисто косметическое заживление без реальных Ран, эффекта не требует (без изменений).",
    source: "Дар Слаанеш (Immortal Beauty)",
    reader: "packs-src Immortal_Beauty, запись immortalBeauty-regen (kind:\"trait\", entry.when.anyOf+condition) — module/rules/mech-when.mjs::entryWhenOk (whenCondition/PREDICATES.hasCondition); Состояния — module/constants/conditions.mjs (lostHands/…)"
  },
  "gift.slaanesh.kissOfDeath": {
    label: "Реализовано полностью: кнопка на предмете запускает встречный тест W+Cor.b×5 vs W+Cor.b×5, победа — d10 непогл. R Dmg за Успех (margin) прямо в Раны; убийство — 1d5 Бесчестия/снятие Усталости/лечение 1d10+W.b носителю, кнопка «Констатировать смерть», метка на жертве удваивает цену её Спасения (sheets/tabs/death.mjs)",
    source: "Дар Слаанеш (Kiss of Death)",
    reader: "packs-src Kiss_of_Death, запись kind:\"script\" (kissOfDeath-attack) — module/apps/item-script.mjs::executeItemCode; module/rules/kiss-of-death.mjs + sheets/tabs/death.mjs (удвоение цены Спасения)"
  },
  "gift.slaanesh.knightOfSlaanesh": {
    label: "+20 на тесты управления механизировано отдельной записью kind:\"testMod\" (modScope:skill, skillKey:operate — единственный в системе Навык вождения/пилотирования, отдельного «верхового» Навыка нет) на этом же предмете; действует на все специализации Управления разом (surface/aeronautica/voidship), галочка в диалоге броска — эта часть НЕ тронута данной работой. Реализовано (wdbc-1rno) остальное: готовый Ритуал «Призыв Связанного Скакуна (Слаанеш)» — простым 5-минутным ритуалом без теста призывает Скакуна Слаанеш из Бестиария сразу Миньоном без слота, с реальным тикающим сроком дестабилизации, который стоит, пока чемпион верхом; Владычество против СВОЕГО скакуна — автопобеда без теста. Второй Ритуал того же Дара вселяет демона в уже имеющегося скакуна/технику чемпиона — книга не даёт для этого исхода отдельного ЧИСЛОВОГО бонуса сверх уже существующего +20 (та запись testMod действует безусловно, не только «при вселении»), поэтому вселение здесь лишь помечает одержимость (flags.mountPossession) для честной подписи на листе скакуна и совместимости с module/rules/mount.mjs::isPossessed/possessionOf. НЕ реализовано: форма «Вселение» отдельно от «Истинной Формы» (намеренно, см. Кхорн); освобождение демона из скакуна/техники — книга не описывает его явно для этого Дара.",
    source: "Дар Слаанеш (Knight of Slaanesh)",
    reader: "packs-src/mutations/Дары_Богов/Слаанеш/Knight_of_Slaanesh___Рыцарь_Слаанеш_EdwbZMDBWbqbIBSb.json (entries knightOfSlaanesh-operate уже была, +knightOfSlaanesh-ritual/-ritual-mount новые) + packs-src/rituals/Архетипа/Summon_the_Bound_Mount___Призыв_Связанно_KnightSlaanR3c1x.json + Bind_the_Mount_into_a_Vehicle___Вселение_KnightSlMountS3c.json; module/apps/demon-mount.mjs::bindDemonMount"
  },
  "gift.slaanesh.lordOfSloth": {
    label: "Иммунитет к пост-эффектам/зависимостям от наркотиков механизирован (rollAddictionTest никогда не ставит зависимость этому носителю, каким бы ни был бросок) — capability покрывает ТОЛЬКО остаток: никаких негативных эффектов от еды (включая яды в пище) и не набирает вес от обжорства не смоделированы — в системе нет ни механики яда через пищу отдельно от общего свойства оружия Toxic, ни трекера веса тела персонажа (rig.mjs весит только снаряжение)",
    source: "Дар Слаанеш (Lord of Sloth)",
    reader: "module/sheets/tabs/drugs.mjs hasRuleFlag(actor, LORD_OF_SLOTH_CAPABILITY) — rollAddictionTest() короткое замыкание перед тестом Зависимости от наркотиков"
  },
  "gift.slaanesh.nobleBearing": {
    label: "Игнор штрафов Трудного Ландшафта механизирован отдельной записью kind:\"terrainIgnore\" (все 11 свойств) на этом же предмете. ПРОВЕРЕНО ЗАНОВО (13.09.2026, повторно 16.09.2026): остаток — «ходит по поверхности жидкостей на телекинетических полях» — это не разновидность Трудного Ландшафта (тот покрывает только «лужу воды/крови» как модификатор теста, module/regions/difficult-terrain.mjs), а способность пересекать глубокую воду БЕЗ плавания/погружения; в системе нет ни подсистемы плавания/утопания, ни препятствия «глубокая вода непроходима» вообще ни для одного актора — гасить нечего, ходить по воде и так можно, потому что система не проверяет обратное. Перепроверка 16.09.2026 на новых примитивах сессии — ничего не меняют.",
    source: "Дар Слаанеш (Noble Bearing)",
    reader: "ЧЕРЕЗ ЗАПИСИ (справка Аудита 04.12.2026): механика — отдельными записями Конструктора на том же предмете, см. label. "
  },
  "gift.slaanesh.progenitor": {
    label: "+30 социальные и +30 встречные (психосилы/психоатаки) с прямыми потомками механизированы двумя записями kind:\"testMod\" на этом же предмете (галочки — игрок решает применимость по цели). ПРОВЕРЕНО ЗАНОВО (13.09.2026, повторно 16.09.2026): остаток — репродуктивные способности вне числовых полей (нет счётчика фертильности/беременности ни у одного актора); автопобеда в тестах Одержимости и «неограниченное Бесчестие» на трансформацию Хоста при возвышении в Демоничество — гасить нечего программно: «Атака Одержимости»/трансформация демона в Хоста НИГДЕ в коде не реализована как тест (demon-mechanics.mjs::DEMON_FORMS её только упоминает текстом), автопобеждать/удешевлять нечего, пока сам тест не существует. По просьбе пользователя вынесено отдельным тикетом (найден дубль — уже существовал wdbc-q267 на ту же механику от Fruit of Flesh, wdbc-1rno.7 закрыт как дубль, Прародитель добавлен кандидатом в wdbc-q267).",
    source: "Дар Слаанеш (Progenitor)",
    reader: "ЧЕРЕЗ ЗАПИСИ (справка Аудита 04.12.2026): механика — отдельными записями Конструктора на том же предмете, см. label. "
  },
  "gift.slaanesh.resplendentRaiment": {
    label: "Снаряжение выглядит как Best.Q (физически, не иллюзия); раз за бой/сцену+1 Бесчестия: видящие проходят W-30 или видят только чемпиона до след. Хода",
    source: "Дар Слаанеш (Resplendent Raiment)",
    reader: "Реализовано (wdbc-sk8s): кнопка «👑 Блистательные Одеяния» (вкладка БОЙ) → module/combat/resplendent-raiment.mjs. Лимит раз за бой/сцену — game.combat?.started выбирает unit (battle/scene), throttleCount из cooldown.mjs. Трата Очка Бесчестия — system.fate.value. W-30 против всех токенов сцены кроме отмеченных кастером в диалоге исключений (LOS не автоматизирован). Провал ставит информационный флаг seesOnlyCaster — не enforced в движке видимости."
  },
  "gift.slaanesh.senseOfLust": {
    label: "Доп. чувство: засекает сексуальные эмоции в радиусе Cor.b км с направлением/природой, особенно чётко — влечение к самому чемпиону. Оставлен честной заглушкой по прямому указанию пользователя (сессия 12.09.2026, кластер Тзинч/по аналогии — тот же вывод подтверждён 13.09.2026, и ЕЩЁ РАЗ 15.09.2026 после перепроверки на новых примитивах сессии — actor-control.mjs/Cor.b-Пробитие/parasite-trait/condition-ticks generic-хук ничего не меняют, т.к. в системе физически нет данных «сексуальное влечение»/«нашёл бы привлекательным» ни у одного актора — не пробел в канале, пробел в самих данных): ни цены, ни триггера, ни числового порога в тексте нет — это чистый нарративный детектор без единого механического последствия где-либо в системе (никто не читает «нашёл бы персонажа привлекательным» программно), решение целиком за столом.",
    source: "Дар Слаанеш (Sense of Lust)",
    reader: "ПРАВИЛО СТОЛА (решение Сергея 12–15.09.2026): честная заглушка — ГМ."
  },
  "gift.slaanesh.touchOfPain": {
    label: "+30 на тесты пыток механизировано отдельной записью kind:\"testMod\" (modScope:skill, skillKey:interrogate — тот же Навык, что Искусная Пытка/skillful-torture.mjs использует для теста пытки) на этом же предмете. РЕАЛИЗОВАНО ЗАНОВО (13.09.2026): безоружные/природные атаки игнорируют T.b Поглощения (module/combat/touch-of-pain.mjs::touchOfPainActive, гейт по integralAttack — тот же признак, что уже даёт Touch of Entropy) И получают Shocking СИНТЕТИЧЕСКИ на КАЖДОМ выстреле этого конкретного носителя (module/combat/attack.mjs добавляет запись в список свойств удара — не пишет на сам предмет Кулака/Пинка, иначе получили бы все персонажи с голыми руками). «Живых целей» не различается (в системе нет классификатора живое/неживое) — применяется шире буквы книги. НЕ смоделировано: Критические Эффекты от таких атак никогда не убивают/не калечат — Крит-Эффекты в системе свободный текст, автоподмены исхода нет ни у одного источника нигде.",
    source: "Дар Слаанеш (Touch of Pain)",
    reader: "module/combat/touch-of-pain.mjs (touchOfPainActive), module/combat/attack.mjs (синтетическая запись Shocking + wp.touchOfPainIgnoreTb), module/combat/attack-card.mjs/module/hooks.mjs (data-touch-of-pain), module/combat/damage.mjs (tb=0)"
  },
  "gift.tzeentch.akashicLibrary": {
    label: "Критический успех в тесте Знания — самоподтверждение игрока (какой тест и что узнано — реплика за столом, движку нечего перепроверять), capability покрывает эту половину без цены. Расплата реализована (wdbc-1rno) записью kind:\"script\" на этом же предмете (цена 1 Бесчестие): реальный тест Cor+10, провал = 1 Порчи + 1d5 непоглощаемого E Dmg в голову (woundLossUpdates)",
    source: "Дар Тзинч (Akashic Library)",
    reader: "packs-src/mutations/Дары_Богов/Тзинч/Akashic_Library___Библиотека_Акаши_fmzZfu6MqEF65ZJS.json (entry akashicLibrary-use) — исполняется module/apps/item-script.mjs::executeItemCode"
  },
  "gift.tzeentch.countenanceOfTzeentch": {
    label: "Базовый +10 Обман/Пристальность и доп. +30 против союзников механизированы четырьмя записями kind:\"testMod\" на этом же предмете (тот же приём галочки-выбора, что у Кхорна/Нургла/Слаанеш). Общий остаток четырёх Даров «Лик <Бога>» (wdbc-1rno) реализован ОБЩИМ модулем module/rules/countenance-of-gods.mjs: свободное действие −1 Очко Бесчестия → рейтинг Страха 3 (флаг + чат-карточка). «Демоны Тзинча ниже Герольда признают авторитет при Inf 30+» — ЧЕСТНО НЕ механизировано, тот же вывод, что у остальных трёх Даров.",
    source: "Дар Тзинч (Countenance of Tzeentch)",
    reader: "module/rules/countenance-of-gods.mjs (buildCountenanceFearFlag/COUNTENANCE_INFO), packs-src Countenance_of_Tzeentch (entries countenanceOfTzeentch-deceive30/-scrutiny30, countenanceOfGods-tzeentch-fear) — script исполняется module/apps/item-script.mjs::executeItemCode"
  },
  "gift.tzeentch.devourerOfKnowledge": {
    label: "Реализована кража Навыка: кнопка на предмете, диалог выбора Навыка жертвы, +1 сутки чемпиону/−1 сутки жертве (откат по «Календарю»), 9 дней подряд той же пары жертва+Навык — навсегда (Дружественный для Продвижения). «9 минут» не считаются (Состязания в системе вообще не списывают ОД программно). «Воспоминание» — чистый нарратив, не реализовано",
    source: "Дар Тзинч (Devourer of Knowledge)",
    reader: "packs-src Devourer_of_Knowledge, запись kind:\"script\" (devourerOfKnowledge-attack); module/rules/devourer-of-knowledge.mjs (откат/грант) — hooks.mjs::updateWorldTime, sources.mjs"
  },
  "gift.tzeentch.devourerOfTime": {
    label: "Реализовано кнопкой: «застал Врасплох» — ручной выбор целей (как «Цель Врасплох» в окне атаки), доп. Ход в конце инициативы на весь бой (один раз), застигнутые теряют полудействие в этот доп. Ход КАЖДЫЙ раунд до конца боя",
    source: "Дар Тзинч (Devourer of Time)",
    reader: "packs-src Devourer_of_Time, запись kind:\"script\" (devourerOfTime-catch); module/combat/devourer-of-time.mjs (доп. Ход/список жертв), module/combat/extra-turn.mjs (примитив доп. Хода) — такт списания ОД в module/hooks.mjs::updateCombat"
  },
  "gift.tzeentch.etherealSwarm": {
    label: "Реализовано (wdbc-1rno): призыв — kind:\"script\" на предмете (Inf.b Крикунов на Cor.b минут, worldTime-срок). Поглощение попадания — кнопка «Эфирная Стая» в карточке атаки (module/combat/defense.mjs::_performEtherealSwarm), тест Cor+0, честно НЕ через spendReaction (книга прямо оговаривает «не тратит Реакций»). Кнопка рендерится только когда у цели реально есть непустой/неистёкший остаток (attack.mjs считает activeSwarm(defenderActor, worldTime) и прокидывает в attack-card.mjs). capabilityKey остался зонтиком без цены — цена в 2 ОД переехала на саму script-запись.",
    source: "Дар Тзинч (Ethereal Swarm)",
    reader: "module/rules/ethereal-swarm.mjs (activeSwarm/consumeSwarmScreamer), module/combat/attack.mjs (activeSwarm→swarm в attack-card), module/combat/defense.mjs::_performEtherealSwarm (кнопка в карточке атаки), module/hooks.mjs (клик кнопки); packs-src Ethereal_Swarm (entry etherealSwarm-summon) — исполняется module/apps/item-script.mjs::executeItemCode"
  },
  "gift.tzeentch.falseWitness": {
    label: "ПОДТВЕРЖДЕНО ЧЕСТНОЙ ЗАГЛУШКОЙ (12.09.2026, повторно 13.09.2026, повторно 15.09.2026): автослышит и распознаёт любую ложь (не честное заблуждение) в радиусе Cor м — «распознаёт ложь» движку в принципе негде проверить, правда/ложь реплики целиком в голове ГМа, данных об этом в системе нет и не может появиться. Единственный формально механический кусочек — плата 1 Очко Бесчестия за расширение радиуса до Cor км до конца сцены (реальный такт есть, apps/game-session.mjs) — но её автоматизация не имела бы функционального потребителя: ни одна часть системы не читает «в радиусе ли цель», список услышанной лжи не формируется — декоративная кнопка без механики за ней, решено не тащить. Перепроверка 15.09.2026 на новых примитивах сессии (actor-control.mjs/Cor.b-Пробитие/parasite-trait/condition-ticks generic-хук) — ничего не меняют, пробел в данных («истинность высказывания»), не в канале.",
    source: "Дар Тзинч (False Witness)",
    reader: "ПРАВИЛО СТОЛА (решение Сергея 12–15.09.2026): честная заглушка — ГМ."
  },
  "gift.tzeentch.hiddenThreat": {
    label: "РЕАЛИЗОВАНО (15.09.2026 wdbc-1rno.1 + 16.09.2026 wdbc-1rno.2): кнопка на предмете тратит 1 Очко Бесчестия, ставит флаг actor.flags.warhammer-dbc.hiddenThreatPending. На следующей атаке этого актора (module/combat/attack.mjs) флаг снимается, атака получает общий тип Незримое (module/rules/unseen-attack.mjs) с её собственным −50 к реактивному тесту засечения, и — теперь буквально по книге (стр. 32) — Уклонение/Парирование цели РЕАЛЬНО заблокированы (disabled-кнопки с полными данными, module/combat/attack-card.mjs::defenseSection), пока цель не засечёт атаку Психочутьем/Технологиям (module/combat/unseen-attack.mjs::_performUnseenDetect) — успех снимает disabled клиентским DOM-разблоком той же карточки (module/hooks.mjs). Общий примитив (wp.unseen, гейт, персистентное засечение Ноосферным Сканированием/Варп-Зрением) — не только под этот Дар, читает любая Незримая атака системы.",
    source: "Дар Тзинч (Hidden Threat)",
    reader: "пак-скрипт Дара (kind:\"script\" hiddenThreat-mark) — тратит Очко и сам ставит флаг hiddenThreatPending; module/rules/hidden-threat.mjs (isHiddenThreatPending/consumeHiddenThreatPending), module/rules/unseen-attack.mjs (общий примитив: isUnseenAttack/isUnseenDetected/markUnseenDetectedUntilNextTurn/hasWarpSight), module/combat/attack.mjs (снятие флага, сборка unseen/unseenDetected/unseenPenalty), module/combat/attack-card.mjs::defenseSection (гейт кнопок + кнопки засечения), module/combat/unseen-attack.mjs (_performUnseenDetect — реальный тест, штраф параметризован), module/hooks.mjs (обработчик .wh-unseen-detect-btn — клиентский разблок Уклонения/Парирования); пак-предмет: kind:\"script\" hiddenThreat-mark"
  },
  // «Infernal Armiger» физически лежит 4 файлами в packs-src/mutations/Дары_Богов/Тзинч/,
  // но system.god у них — khorne/nurgle/slaanesh/tzeentch по отдельности (не все 4 в Тзинче,
  // как предполагала папка). Найдено 24.08.2026 при живой проверке mutationItemData() против
  // собранного пака (см. wdbc-1rno) — ИСХОДНО все 4 получили один и тот же capabilityKey
  // (ошибка группировки по папке вместо system.god), здесь исправлено на 4 разных ключа.
  // САМ ТЕКСТ benefit во всех 4 документах при этом одинаковый («Розовый Ужас», демон Тзинча) —
  // не совпадает со статической библиотекой module/constants/mutations.mjs (там у Кхорна
  // «Кровопускатель», у Нургла «Чумонос», у Слаанеш «Демонетка», у Тзинча «Розовый Ужас» —
  // 4 РАЗНЫХ текста). Похоже на баг импорта контента в packs-src (не тема Механики) —
  // флагнуто отдельной задачей, не правится здесь.
  "gift.khorne.infernalArmiger": {
    label: "Реализовано (wdbc-1rno, шаги B-F): готовый Ритуал «Призыв Связанного Оруженосца (Кхорн)» — простым 10-минутным ритуалом без теста призывает Кровопускателя из Бестиария (сразу Миньоном без слота); второй Ритуал того же Дара вселяет его в выбранное оружие, превращая в Демоническое Оружие (+W.b Dmg/Pen, module/apps/armiger-weapon.mjs, без случайной таблицы Осквернения — нет броска, нет оснований для рандома), изгнание из оружия ВСЕГДА его уничтожает. Владычество против СВОЕГО Оруженосца — автопобеда без теста (module/rules/dominator.mjs::isOwnArmiger, сверка по имени+флагу armigerBound). Демон несёт Черту «Тоньше Завесы»: тест Нестабильности получает Cor.b ХОЗЯИНА (кросс-акторный modValueMode:\"masterCharBonus\", module/rules/resolve-test.mjs), но только пока Хозяин в пределах ПОЛНОЙ Порчи (Cor, не Cor.b) метров — module/rules/armiger-veil-range.mjs меряет по живым токенам сцены. НЕ реализовано: «при Inf 60 демон становится возвышенным» — статус-апгрейд, решение стола",
    source: "Дар Кхорн (Infernal Armiger)",
    reader: "packs-src/mutations/Дары_Богов/Кхорн/Infernal_Armiger___Инфернальный_Оруженос_felvy1sj4gIJFbIQ.json (entries infernalArmiger-ritual/-ritual-weapon) + packs-src/rituals/Архетипа/Summon_the_Bound_Armiger___Призыв_Связан_ArmigerKhorneQ1a.json + Bind_the_Armiger_into_a_Weapon___Вселени_ArmigerKhWeapQ1a.json + packs-src/traits/Thinner_Veil__Master_s_Corruption____Тон_ArmigerVeilThin1.json"
  },
  "gift.nurgle.infernalArmiger": {
    label: "Реализовано (wdbc-1rno, шаги B-F): готовый Ритуал «Призыв Связанного Оруженосца (Нургл)» — простым 10-минутным ритуалом без теста призывает Чумоноса из Бестиария (сразу Миньоном без слота); второй Ритуал того же Дара вселяет его в выбранное оружие, превращая в Демоническое Оружие (+W.b Dmg/Pen, без случайной таблицы Осквернения — нет броска, нет оснований для рандома), изгнание из оружия ВСЕГДА его уничтожает. Владычество против СВОЕГО Оруженосца — автопобеда без теста (module/rules/dominator.mjs::isOwnArmiger). Демон несёт Черту «Тоньше Завесы»: тест Нестабильности получает Cor.b ХОЗЯИНА (кросс-акторный modValueMode:\"masterCharBonus\"), но только в пределах ПОЛНОЙ Порчи (Cor) метров от него (module/rules/armiger-veil-range.mjs). НЕ реализовано: «при Inf 60 демон становится возвышенным» — статус-апгрейд, решение стола",
    source: "Дар Нургл (Infernal Armiger)",
    reader: "packs-src/mutations/Дары_Богов/Нургл/Infernal_Armiger___Инфернальный_Оруженос_ai4mBT9bhVwZqx8t.json (entries infernalArmiger-ritual/-ritual-weapon) + packs-src/rituals/Архетипа/Summon_the_Bound_Armiger___Призыв_Связан_ArmigerNurgleQ2b.json + Bind_the_Armiger_into_a_Weapon___Вселени_ArmigerNuWeapQ2b.json + packs-src/traits/Thinner_Veil__Master_s_Corruption____Тон_ArmigerVeilThin1.json"
  },
  "gift.slaanesh.infernalArmiger": {
    label: "Реализовано (wdbc-1rno, шаги B-F): готовый Ритуал «Призыв Связанного Оруженосца (Слаанеш)» — простым 10-минутным ритуалом без теста призывает Демонетку из Бестиария (сразу Миньоном без слота); второй Ритуал того же Дара вселяет её в выбранное оружие, превращая в Демоническое Оружие (+W.b Dmg/Pen, без случайной таблицы Осквернения — нет броска, нет оснований для рандома), изгнание из оружия ВСЕГДА его уничтожает. Владычество против СВОЕГО Оруженосца — автопобеда без теста (module/rules/dominator.mjs::isOwnArmiger). Демон несёт Черту «Тоньше Завесы»: тест Нестабильности получает Cor.b ХОЗЯИНА (кросс-акторный modValueMode:\"masterCharBonus\"), но только в пределах ПОЛНОЙ Порчи (Cor) метров от него (module/rules/armiger-veil-range.mjs). НЕ реализовано: «при Inf 60 демон становится возвышенным» — статус-апгрейд, решение стола",
    source: "Дар Слаанеш (Infernal Armiger)",
    reader: "packs-src/mutations/Дары_Богов/Слаанеш/Infernal_Armiger___Инфернальный_Оруженос_Ot9gweExln1toPnn.json (entries infernalArmiger-ritual/-ritual-weapon) + packs-src/rituals/Архетипа/Summon_the_Bound_Armiger___Призыв_Связан_ArmigerSlaanQ3c1.json + Bind_the_Armiger_into_a_Weapon___Вселени_ArmigerSlWeapQ3c.json + packs-src/traits/Thinner_Veil__Master_s_Corruption____Тон_ArmigerVeilThin1.json"
  },
  "gift.tzeentch.infernalArmiger": {
    label: "Реализовано (wdbc-1rno, шаги B-F): готовый Ритуал «Призыв Связанного Оруженосца (Тзинч)» — простым 10-минутным ритуалом без теста призывает Розового Ужаса из Бестиария (сразу Миньоном без слота); второй Ритуал того же Дара вселяет его в выбранное оружие, превращая в Демоническое Оружие (+W.b Dmg/Pen, без случайной таблицы Осквернения — нет броска, нет оснований для рандома), изгнание из оружия ВСЕГДА его уничтожает. Владычество против СВОЕГО Оруженосца — автопобеда без теста (module/rules/dominator.mjs::isOwnArmiger). Демон несёт Черту «Тоньше Завесы»: тест Нестабильности получает Cor.b ХОЗЯИНА (кросс-акторный modValueMode:\"masterCharBonus\"), но только в пределах ПОЛНОЙ Порчи (Cor) метров от него (module/rules/armiger-veil-range.mjs). НЕ реализовано: «при Inf 60 демон становится возвышенным» — статус-апгрейд, решение стола; расщепление Ужаса на двух Синих Ужасов при вселении в оружие — отдельная неисследованная механика",
    source: "Дар Тзинч (Infernal Armiger)",
    reader: "packs-src/mutations/Дары_Богов/Тзинч/Infernal_Armiger___Инфернальный_Оруженос_dhnszZq38C0nRzNH.json (entries infernalArmiger-ritual/-ritual-weapon) + packs-src/rituals/Архетипа/Summon_the_Bound_Armiger___Призыв_Связан_ArmigerTzeenQ4d2.json + Bind_the_Armiger_into_a_Weapon___Вселени_ArmigerTzWeapQ4d.json + packs-src/traits/Thinner_Veil__Master_s_Corruption____Тон_ArmigerVeilThin1.json"
  },
  "gift.tzeentch.knightOfTzeentch": {
    label: "Реализовано (wdbc-1rno): готовый Ритуал «Призыв Связанного Скакуна (Тзинч)» — простым 5-минутным ритуалом без теста призывает Диск Тзинча из Бестиария сразу Миньоном без слота, с реальным тикающим сроком дестабилизации, который стоит, пока чемпион верхом. Владычество против СВОЕГО скакуна — автопобеда без теста. Второй Ритуал того же Дара вселяет демона в уже имеющегося скакуна/технику чемпиона: И скакуну/технике, И всаднику выдаётся предмет-forcefield (rating 1-50, overloadThreshold:0 — «не перегружается», тот же приём, что у готовых Даров с похожей прозой). НЕ реализовано: форма «Вселение» отдельно от «Истинной Формы» (намеренно, см. Кхорн); освобождение демона из скакуна/техники — книга не описывает его явно для этого Дара (щиты, выданные вселением, тоже не снимаются автоматически).",
    source: "Дар Тзинч (Knight of Tzeentch)",
    reader: "packs-src/mutations/Дары_Богов/Тзинч/Knight_of_Tzeentch___Рыцарь_Тзинча_de3gvGhKnV1szIK0.json (entries knightOfTzeentch-ritual/-ritual-mount) + packs-src/rituals/Архетипа/Summon_the_Bound_Mount___Призыв_Связанно_KnightTzeenR4d2x.json + Bind_the_Mount_into_a_Vehicle___Вселение_KnightTzMountS4d.json; module/apps/demon-mount.mjs::bindDemonMount (createEmbeddedDocuments forcefield на mount+riderActor)"
  },
  "gift.tzeentch.mutableSoul": {
    label: "9 минут медитации: сменить Природу Дара как псайкер на любую другую; если не был псайкером — Трейт Psyker(PR0)",
    source: "Дар Тзинч (Mutable Soul)",
    reader: "Оба поля, которые меняет находка, уже редактируются напрямую без этой находки — не «стаб», а обычный самостоятельный доступ игрока к своему листу: actor.system.psyker.class («Природа Дара» — <select> bound/unbound/daemonic, templates/actor/parts/tab-psy.hbs:52-56) и actor.system.isPsyker (галочка «Пси-Пробуждение» в меню листа ⚙ → «Открыть доступ», module/sheets/actor-sheet.mjs::_sheetToggleEntries/_accessSubmenu, actor.update без доп. проверок). Находка лишь даёт СЮЖЕТНОЕ право это сделать (было бы читом без неё) — механически ставить галочку/выбирать пункт списка не нужно программировать отдельно. НЕ проверяется кодом: «если ещё не был псайкером» (игрок сверяет по своему же листу) и 9 минут медитации (тайминг, как и прочие «X минут» в этом паке)."
  },
  "gift.tzeentch.omniglot": {
    label: "ПОДТВЕРЖДЕНО ЧЕСТНОЙ ЗАГЛУШКОЙ (12.09.2026, повторно 13.09.2026, повторно 15.09.2026, «пока»): понимает все языки (устные и письменные) и автоматически расшифровывает любые коды/шифры, не даёт говорить/писать на них. Навык Язык реально есть, но НИГДЕ в коде понимание речи/текста/шифра не гейтится тестом Навыка — чистый нарратив, ГМ решает за столом; ни один Item/Actor не несёт поле language, текст описаний всегда виден целиком. Находка обещает автоуспех там, где в системе и так нет проверки — нечего обходить кодом. Перепроверка 15.09.2026 на новых примитивах сессии (actor-control.mjs/Cor.b-Пробитие/parasite-trait/condition-ticks generic-хук) — ничего не меняют, пробел в данных («язык документа/NPC»), не в канале. Если позже появится языковой гейт (документы/NPC-речь с полем language) — вернуться и пересмотреть.",
    source: "Дар Тзинч (Omniglot)",
    reader: "ПРАВИЛО СТОЛА (решение Сергея 12–15.09.2026): честная заглушка — ГМ."
  },
  "gift.tzeentch.perfectSorcerer": {
    label: "Реализовано: снимает книжный запрет Высшего Колдовства по Покровительству (гейт на манифестации, не только на изучении); даёт Фокус Колдовства/Демонологии/Высшего Колдовства/всех Фундаментальных Дисциплин (wdbc-l6zg, видно на вкладке МИСТИКА как отмеченные заблокированные чипы). НЕ реализовано: обучение других психосилам (в системе такой механики нет вовсе, решено пока игнорировать)",
    source: "Дар Тзинч (Perfect Sorcerer)",
    reader: "module/rules/perfect-sorcerer.mjs::highSorceryManifestBlocked/perfectSorcererFocusDisciplines, гейт в module/sheets/tabs/psychic.mjs::showManifestDialog, чипы Фокуса — module/rules/psy-focus.mjs + module/sheets/sheet-helpers.mjs (context.psyFocus)"
  },
  "gift.tzeentch.personalAdaptation": {
    label: "Реализовано: после КАЖДОГО встречного теста (не только победы) +5 к Порогу дальнейших встречных тестов против той же цели, капируется +(⌈Cor.b/2⌉)×5, срок 9 лет от последнего применения. Бонус применяется автоматически при разрешении (не галочкой — вид теста выбирается уже после сбора модификаторов диалога), своей строкой в карточке",
    source: "Дар Тзинч (Personal Adaptation)",
    reader: "module/rules/personal-adaptation.mjs (чистая логика); module/rules/kind-outcome.mjs (сторона-инициатор при авто-NPC-сопернике), module/sheets/actor-sheet.mjs::_maybePostOpposedComparison (сторона-ответчик при живом инициаторе), module/hooks.mjs::\"opposedResponse\" (прокидывает uuid инициатора ответчику)"
  },
  "gift.tzeentch.spellwise": {
    label: "Переброс тестов Пси-чутья (Psyniscience) механизирован отдельной записью kind:\"reroll\" на этом же предмете. РЕАЛИЗОВАНО ЗАНОВО (13.09.2026): «изучает Psyniscience, даже не будучи псайкером» — чистыми ДАННЫМИ через уже готовый второй режим записи «Возможность» (capabilityMode:\"aptOverride\", wdbc-zk69): Психочутьё всегда считается Дружественным Навыком, независимо от Покровительства/склонностей — ноль нового кода, тот же примитив, что у Африэль/Эльданар/Серого Человека. НЕ смоделировано: автоопознание наблюдаемых психосил/ритуалов (в системе нет теста «распознать чужую силу» вообще); при Forbidden Lore(Psykers) выше атакующего псайкера — перебрасывает Избегания/встречные тесты — упирается в живое сравнение СТУПЕНИ ОБУЧЕННОСТИ Навыка ДВУХ акторов, которого конвейер тестов не поддерживает (тот же архитектурный класс пробела, что у The Equalizer/Уравнителя этого же тикета).",
    source: "Дар Тзинч (Spellwise)",
    reader: "packs-src Spellwise (entry spellwise-psyniscience-friendly, capabilityMode:\"aptOverride\") — module/rules/item-rules.mjs (конвертация в grantAptitudeOverride), module/rules/aptitude-overrides.mjs::resolveAptitudeOverride"
  },
  "gift.tzeentch.sundering": {
    label: "Реализовано ПОЛНОСТЬЮ: опция «Разделение» в диалоге Спасения от смерти — 1 Очко Бесчестия, спавн 2 клонов ЧЕМПИОНА (не бестиарный статблок) с S/T−20, 9 Ран, Размер−1, тремя Трейтами (сами Трейты — честные заглушки, механики у них нет), ПОЛНОЙ копией предметов (снаряжение + попутно поддерживаемые психосилы/навигационные силы — те же isSustained-предметы), синхронизированной инициативой чемпиона; урон ВСЕХ атак копий d10→d5→флэт в основном боевом конвейере; конец сцены (общий такт game-session.mjs) удаляет копии, возвращает чемпиона с 0 Ран на месте одной из них (выбор игрока). НЕ реализовано: поддерживаемые «техночудеса» — в системе у type:\"techPower\" нет isSustained вовсе, копировать нечего (архитектурный предел, не находки); «не соткано из Варпа» — чисто нарративная деталь оружия без поля в схеме",
    source: "Дар Тзинч (Sundering)",
    reader: "module/rules/sundering.mjs (клон-система/трейты/даунгрейд урона — чистая логика); module/combat/sundering.mjs (спавн/инициатива/откат конца сцены); module/sheets/tabs/death.mjs::doSundering (опция диалога Спасения); module/combat/attack.mjs (гейт даунгрейда по SUNDERING_COPY_FLAG); module/apps/game-session.mjs (откат конца сцены/сессии)"
  },
  "gift.tzeentch.theUnnameable": {
    label: "ПОДТВЕРЖДЕНО ЧЕСТНОЙ ЗАГЛУШКОЙ (12.09.2026, повторно 13.09.2026, повторно 15.09.2026): через 9 минут после произнесения имени чемпиона вслух — получает воспоминание всего сказанного в ±9 минут в том же месте, понимая любые языки/шифры; может сознательно подавить, теряя пропущенное. Суммирует пробелы сразу нескольких находок кластера: нужно знать, ЧТО было сказано вслух в игре и КЕМ (в системе нет журнала внутриигровой речи — чат Foundry внеигровой, не «сказанное персонажем»), было ли произнесено ИМЯ чемпиона (не отслеживается), а «понимает все языки/шифры» — тот же вывод, что у Omniglot: понимание в системе и так ничем не гейтится, нечего обходить. Перепроверка 15.09.2026 на новых примитивах сессии — ничего не меняют, пробел в данных (журнал речи, триггер «имя произнесено»), не в канале.",
    source: "Дар Тзинч (The Unnameable)",
    reader: "ПРАВИЛО СТОЛА (решение Сергея 12–15.09.2026): честная заглушка — ГМ."
  },
  "gift.tzeentch.wishGranter": {
    label: "Автоманифестация психосилы, исполняющей чужое желание, остаётся отыгрышем — какая психосила и как именно она исполняет желание, движку нечего перепроверять, capability покрывает эту половину без цены. Расплата реализована (wdbc-1rno) записью kind:\"script\" на этом же предмете (цена 1 Бесчестие): честный DialogV2.confirm «помогло ли загадавшему больше, чем чемпиону» (решение ГМа), при «да» — реальные 2d10+9 непоглощаемого урона в Раны (woundLossUpdates)",
    source: "Дар Тзинч (Wish Granter)",
    reader: "packs-src/mutations/Дары_Богов/Тзинч/Wish_Granter___Исполнитель_Желаний_akjEjRFJVJmergmU.json (entry wishGranter-manifest) — исполняется module/apps/item-script.mjs::executeItemCode"
  },

  // ── Общие мутации (wdbc-1rno) — активные/переключаемые способности,
  // заглушка данными, reader пуст сознательно ──
  "mutation.spatialInstability": {
    label: "Кнопка «Стать Бесплотным»: Incorporeal на Cor.b Раундов (метка tempGrant, снимается сама на смену Раунда), не чаще раза в (12−Cor.b) часов игрового времени — свой worldTime-откат на предмете (throttle Конструктора формулу не читает); «Вернуться в реальность» свободным действием. Субмутации (wdbc-1rno.8): 1 Продление — Очко Бесчестия: +Cor.b Раундов или втянуть выбранных персонажей (материализуются вместе с ним); 2-3 Flyer (20) и 4-5 Страх +1 на время Бесплотности; 6 Ходок Снов — таймер Бесплотности стоит, пока он во сне; 8 Ненависть сквозь Завесу — тест W−20, успех пускает одну рукопашную атаку по материальной цели с его Hatred сквозь запрет «разные планы»; 9 Власть над Варпом — тест W−30 раз в Ход (карточкой; психосилы в системе планы не проверяют, запрещать нечего); 10 Прорыв Грани — Очко Бесчестия: Варп-Прорыв (1d100 по таблице) на ближайшего материального. 7 Разрушитель — только строка-напоминание (AP у предметов сцены в системе нет). «Полудействие/полное действие» не списываются автоматически.",
    source: "Мутация: Spatial Instability (Общие мутации)",
    reader: "module/combat/spatial-instability.mjs (кнопки kind:\"script\" на мутации, помощники elite-api/null-zones-body.mjs), module/rules/spatial-instability.mjs (откат 12−Cor.b ч, продление, Ходок Снов, veilPierce → sheets/attack/dialog.mjs)"
  },

  "mutation.janus": {
    label: "РЕАЛИЗОВАНО ЧАСТИЧНО (wdbc-1rno.3, 20.09.2026): «доп. глаза дают обзор сзади/за угол» — с появлением facing-детекта «Скрытной Атаки» (module/combat/attack.mjs::sneakAttackUnseen) носитель Janus исключён из проверки «атакующий вне обзора цели» целиком — она на него никогда не срабатывает. НЕ смоделировано: полудействие «переместить глаза в другую точку тела» (эффект трактуется как постоянный, пока предмет есть на акторе, не привязан к конкретной активации) и независимая речь второго рта (ни на что в правилах не завязана, нет гейта «речь vs действие»).",
    source: "Мутация: Janus (Общие мутации)",
    reader: "module/rules/janus.mjs (hasJanusRearVision), module/combat/attack.mjs (sneakAttackUnseen — исключение)"
  },
  "mutation.pureForm": {
    label: "РЕАЛИЗОВАНО ПОЛНОСТЬЮ (перепроверено 16.09.2026 — reader ошибочно оставался пустым, тот же класс находки, что «Desiccated», wdbc-1rno): двумя записями kind:\"script\" на этом же предмете, поверх примитива rules/mutation-suppression.mjs (wdbc-1rno) — НЕ удаление, отключение: подавленные Мутации/Дары теряют эффекты (isItemActive() в apps/effects.mjs знает про flags.warhammer-dbc.suppressed), но остаются на листе и возвращаются в прежнем виде. Первая кнопка переключает подавление/безопасный возврат (1 час концентрации туда и обратно предполагается отыгранным, не отсчитывается системой), вторая — аварийный разрыв (мгновенный возврат + 1d10 непогл. R Dmg, rules/wounds.mjs::woundLossUpdates). Триггер разрыва (Оглушение/потеря сознания) не детектируется автоматически — кнопка жмётся по факту события. Искажение снаряжения, надетого в Чистой Форме — на усмотрение ГМа, не смоделировано.",
    source: "Мутация: Pure Form (Общие мутации)",
    reader: "module/rules/mutation-suppression.mjs (setMutationsSuppressed), module/apps/effects.mjs (isItemActive читает flags.warhammer-dbc.suppressed), module/rules/wounds.mjs::woundLossUpdates (аварийный разрыв, 1d10 непогл. урона)"
  },
  "mutation.compression": {
    label: "Реактивная замена Уклонению механизирована (wdbc-1rno, module/rules/compression.mjs + combat/defense.mjs::_performCompression, кнопка «Сжатие» рядом с Уклонением/Парированием на карточке атаки, если место попадания — не Торс): без броска, тратит Реакцию, нивелирует ИМЕННО это попадание, помнит втянутые части (flags.warhammer-dbc.compressedParts), кнопка «Разложить» возвращает часть обратно. НЕ автоматизировано (честно, книга не даёт числа для первых двух и не даёт занять существующий счётчик-таймер для третьего — см. шапку rules/compression.mjs): слепота от втянутой Головы, снижение мобильности от втянутых Ног, автовыпуск удерживаемого оружия/инструмента из втягиваемой Руки — только чат-заметки. Не проверено живьём в Foundry (мир не запущен на момент правки)",
    source: "Мутация: Compression (Общие мутации)",
    reader: "module/combat/defense.mjs — _performCompression/_performExtendBodyPart; module/hooks.mjs — кнопки «Сжатие»/«Разложить»"
  },
  "mutation.mistTransformation": {
    label: "РЕАЛИЗОВАНО ЧАСТИЧНО (reader ошибочно оставался пустым, тот же класс находки, что «Desiccated»/Pure Form, перепроверено 16.09.2026): выдача Трейтов Incorporeal+Flyer(A.b×2) механизирована отдельной записью kind:\"script\" (ручная кнопка на листе предмета) на этом же предмете: клонирует обе Черты из пака, дедуп-проверка, длительность Cor.b минут снимается АВТОМАТИЧЕСКИ (rules/temp-grant.mjs — worldTime-таймер, снятие на updateWorldTime/updateCombat, hooks.mjs). НЕ автоматизированы: частота «Cor.b раз/сутки, не чаще раза в 10−Cor.b Раундов» (throttle Конструктора не умеет формулу, тот же остаток, что у Spatial Instability, wdbc-1rno.8), радиус облака/неуязвимость/блокировка обзора, растворение до Cor.b союзников. wdbc-1rno — не проверено живьём в Foundry (мир не запущен на момент правки)",
    source: "Мутация: Mist Transformation (Общие мутации)",
    reader: "packs-src item mistTransformation-script-entry (kind:\"script\"), module/rules/temp-grant.mjs (worldTime-таймер снятия), module/hooks.mjs (updateWorldTime/updateCombat)"
  },
  "mutation.iconOfBlasphemy": {
    label: "Визуальный канал (Имперцы, видящие проявление в пределах дальности+сектора обзора токена — геометрическое приближение без стен) механизирован отдельной записью kind:\"script\" (wdbc-1rno, throttle 1/бой): W+0 у каждого видящего, провал — system.inRage. Capability покрывает ТОЛЬКО остаток: канал «засекли Пси-чутьём/Ноосферным Сканированием» (нет надёжного способа опросить, у кого сейчас активна такая проверка) и «жертва Ярости считает чемпиона единственным врагом» (поведение ИИ цели, не состояние актора) — оба без числа, только чат-заметка/на усмотрение ГМа",
    source: "Мутация: Icon of Blasphemy (Общие мутации)",
    reader: "module/apps/icon-of-blasphemy.mjs iconOfBlasphemyButtonHtml()/activateIconOfBlasphemy()"
  },
  "mutation.sentientCyst": {
    label: "+3 Провала при провале социального теста механизировано отдельной записью kind:\"failDegMod\" (wdbc-1rno, новый вид записи — считается ПОСЛЕ броска, не галочка) на этом же предмете. Capability покрывает ТОЛЬКО остаток: разум цисты перехватывает контроль на несколько мгновений при ослабевшей концентрации персонажа — по решению ГМа, без числа",
    source: "Мутация: Sentient Cyst (Общие мутации)",
    reader: "ЧЕРЕЗ ЗАПИСИ (справка Аудита 04.12.2026): механика — отдельными записями Конструктора на том же предмете, см. label. "
  },
  "mutation.fruitOfFlesh": {
    label: "12 субмутаций (d10), раз в сутки. Реализованы кодом (kind:\"script\" fruitOfFlesh-activate/-eat на этом же предмете, module/apps/fruit-of-flesh.mjs, диспетчер по item.system.submutation.label): «0» Плод Исцеления — самоотчёт непоглощённого урона (реактивный перехват урона система не умеет, тот же принцип self-report, что Tireless Warrior), плод созревает 3 дня, съевший лечит min(2d10, вместимость). «1» ЭМИ — самоотчёт рейтинга (Haywire в этом движке мгновенный, без персистентного состояния «в поле», нечем гейтить автоматически), ЭМИ-граната Haywire(рейтинг); «не действует на самого персонажа» — не отдельный код, обычный бросок гранаты и так не задевает бросающего. «2-3» Дым — АВТОМАТИЧЕСКАЯ проверка (регион Трудного Ландшафта со свойством smoke под токеном, regions/difficult-terrain.mjs), радиус — самоотчётом (геометрия Region-фигур не читается напрямую), облако удаляется целиком; «завесовая бомба» как отдельный предмет не существует ни у одного оружия в packs-src — граната всегда обычная Дымовая. «4-5» Пламя — тушит Горение себе и радиусу Cor.b м, Flame-граната с рейтингом = максимум magnitude потушенного (condition-ticks.mjs::burningSourceDamage). «6» Оглушение/Беспомощность/Стазис — три РАЗНЫХ триггера (Оглушён/Беспомощен/в Стазисе), каждый снимает своё Состояние и даёт свою фиксированную гранату (Оглушающая/Паутинная/Стазис-Бомба); Стазис — НОВОЕ Состояние (module/constants/conditions.mjs::stasis, заведено по прямому запросу пользователя на основе этой находки): абсолютный иммунитет к урону (TOTAL_IMMUNITY-гейт в combat/damage.mjs::applyDamageToActor, до брони/Ран/Крит-эффектов), «считается Беспомощным» — чисто описательная связь (в реестре Состояний нет кросс-влияния друг на друга), «невозможно сдвинуть с места» — честно не автоматизировано (в системе нет ни одной механики принудительного перемещения вообще). «Не действует на Слаанешитов» (взрыв гранаты) — честно не автоматизировано, в системе нет общего примитива «AoE не действует на покровительство X». «7» Яд/Радиация — снимает Отравление/Радиацию себе и радиусу, граната Blast+Rad(Xd10, X — десятки снятой дозы)+Toxic; Rad(X) — урон в T при пробитии брони (wdbc-x1nz.10), радиации не снято — Рад у гранаты нет. «9» Заточение Силы (только tzeentch) — половина реализована: провал встречного теста на W — самоотчёт-выбор (как и везде в этой находке); цель ищется тем же cross-actor приёмом, что уже даёт rules/psychic-sustain-target.mjs (isSustained && sustainedTargetUuid===actor.uuid); замок — флаг fruitOfFleshLockUuid НА САМОЙ психосиле, блокирует чекбокс «Развеять» в sheets/tabs/psychic.mjs::.psy-sustain-cb (то же место, что уже блокирует Саркофаг Дредноута), разблокировка — по факту уничтожения Плода (fromUuid не резолвится, без отдельного хука на удаление). «...или покинет радиус поддержания» — заведён bd wdbc-efyl (общего понятия «радиус поддержания» нет ни у одной психосилы в системе), подключить сюда когда будет готово. Демонический полу-текст («атака Одержимостью» → «запереть демона») — заведён bd wdbc-q267 (ни «атака Одержимостью» как тестируемое событие, ни «Демонхост» не существуют в системе вообще — целая боевая подсистема, не мелкий примитив), тоже на будущее. «10» Осколки (только khorne) — рейтинг Калечащего РЕАЛЬНО хранится (system.crippledWounds[].rating, wdbc-1rno-совместимая находка вопреки первоначальной ошибочной разведке — не архитектурный пробел): растворяет ВСЕ осколки/застрявшие стрелы себе и радиусу Cor.b м (не только самый мощный), Piercing считается Crippling(3) книжной формулой, Фраг-граната получает Tainted+Crippling(максимум снятого). «11» Тройной Плод — «Бросьте 3 раза без Inf.b» реализовано ОБЩИМ механизмом субмутаций (module/rules/submutations.mjs::multiRollCount/multiRollResults, module/apps/submutations.mjs, module/data/item/mutation.mjs::submutation.multi — новое поле схемы), не точечным кодом для одной находки: точно такая же строка есть у Wings/Крылья «12 — Многокрылый» (проверено пользователем — исправила свою более раннюю ошибочную оценку «единственная во всём тексте»). Дубликаты/попадание на саму multi-roll строку схлопываются в список короче трёх (книжная фраза «или меньше, если были дубликаты» — прямая цитата). Игрок выбирает, какой из до-трёх результатов активировать сейчас (каждый — отдельно, книга не даёт «все три одним кликом»); общий суточный лимит уже даёт framework (одна кнопка kind:\"script\" на весь предмет) — досочинять не пришлось. Остаётся: «8» Пси-атака с уроном (архитектурно блокирована — нет модели «одна атака — общий список жертв» для постфактум-нивелирования у ДРУГИХ целей, и нет примитива «скопировать эффект произвольной психосилы на предмет») — честная заглушка, activateFruitOfFlesh предупреждает для её подписи субмутации.",
    source: "Мутация: Fruit of Flesh (Общие мутации)",
    reader: "module/apps/fruit-of-flesh.mjs::activateFruitOfFlesh/eatHealFruit (диспетчер по submutation.label), module/rules/fruit-of-flesh.mjs (арифметика)"
  },
  "mutation.armourOfTheGods": {
    label: "Реализовано ПОЛНОСТЬЮ: кнопка выдаёт предмет Элитного архетипа «Ironclad/Броненосец» БЕЗ траты опыта — createItem сам раздаёт Size(1)/Unnatural S(4)/T(4)/Divine Plate/9 Талантов (Конструктор самого предмета Архетипа, тот же тракт, что обычная платная покупка); +1d10 Порчи; выдаётся ОТДЕЛЬНАЯ реальная броня «Божественные Латы» (AP 8/10/8/8) — «сливается с текущей бронёй, если лучше» получается бесплатно через штатный максимум AP по локации между надетыми бронями. НЕ реализовано: запрет выбора этой Мутации Астартес/Механикум — в системе нет ни одного гейта отбора Мутаций по расе вообще, не только у этой находки",
    source: "Мутация: Armour of the Gods (Общие мутации)",
    reader: "module/rules/armour-of-the-gods.mjs (данные брони/идемпотентность); module/apps/armour-of-the-gods.mjs::grantArmourOfTheGods (грант архетипа+Порча+броня); packs-src Armour_of_the_Gods, запись kind:\"script\" (armourOfTheGods-grant)"
  },
  "mutation.dullahan": {
    label: "Реализована (wdbc-1rno) ровно половина: «Размер −2, но SPD как у Размера 0» — kind:\"characteristic\" charKey:\"sizeNoSpd\" (тот же приём, что Absurdly Fat/Абсурдно Толстый, wdbc-w8ws: sizeModNoSpd входит в sizeTotal, но rules/character.mjs не пускает его в calcMovement). НЕ смоделировано намеренно: «все попадания — в голову» (своей hit-локации, отдельной от головы, в системе нет — редиректа попаданий по локации нет вовсе, тот же честный пробел, что у Bronze Myrmidon); волосы-щупальца = Multiple Arms(6) — ЛОЖНО прибавило бы полный бюджет из 6 рук для удержания оружия (module/rules/hands.mjs: rating Трейта — уже ПОЛНОЕ число рук, статичное), тогда как книга режет НЕТТО-остаток до 4 стоя и до 2 при ходьбе — заниженный рейтинг (2 или 4) обманул бы в другую сторону, а точного динамического вычета в системе нет; регенерация волос — косметика, ничего не задевает",
    source: "Мутация: Dullahan (Общие мутации)",
    reader: "packs-src/mutations/Общие_мутации/Dullahan___Дуллахан_r2oZnN2JG1ksCkro.json (entry dullahan-size)"
  },

  // ── Общие мутации, партия 2 (wdbc-1rno) — заглушка данными, reader пуст сознательно ──
  "mutation.boneless": {
    label: "+10 A — отдельной записью kind:\"characteristic\". capability (wdbc-1rno.9): ½ I(Cr) Dmg (окр.▲) до Поглощения (combat/damage.mjs, до щитов и брони, строка в карточке); Критический Эффект-перелом (строка таблицы про сломанные кости) не действует, Критические Раны остаются; кнопка «Устоять на ногах» — в полном жёстком доспехе (панцирная/силовая/аспектная броня закрывает все 6 мест) тест не нужен, иначе Athletics+0, провал — Черты Amorphous+Crawler (успех снимает их); в аморфной форме −20 к тестам S и +30 Карабканье без этого −20 (rules/library/boneless.mjs); кнопка «Четвероногий (1)» — выдать/снять Quadruped (1) при модифицированной броне торса. НЕ сделано: −2 к рейтингу Unnatural S в аморфной форме (рейтинг Черты складывается в характеристику при расчёте листа, отдельного «рейтинга» для вычета нет); тест «устоять» не запускается сам — кнопкой, когда персонаж без опоры.",
    source: "Мутация: Boneless (Общие мутации)",
    reader: "module/rules/boneless.mjs (BONELESS_CAP) — combat/damage.mjs (½ I(Cr), переломы), combat/boneless.mjs (кнопки), rules/library/boneless.mjs (аморфная форма)"
  },

  "mutation.breeze": {
    label: "Реализовано: иммунитет к Удушью (kind:\"condition\" immunity — пузырь воздуха в вакууме); терминальная скорость падения не ограничена — снят потолок 25м в уроне от падения (обоюдоостро: с очень большой высоты урон СТАНОВИТСЯ БОЛЬШЕ, не меньше). Попутно чинит общесистемный пробел: тест на Жару/Холод (constants/environment.mjs::tempEffect) раньше был подключён только к display-виджету ГМа, ни для кого не катался — теперь combat/temperature-hazard.mjs::rollTempHazardTest реально катает его (кнопка в виджете Окружения, worldTime-кулдаун по частоте книги, провал — Усталость+1), и Бриз от него полностью освобождён. НЕ реализовано: штраф за сильный ветер и урон от трения атмосферы при входе с орбиты — обоих в системе не существует вообще, ни у кого, нечего обходить",
    source: "Мутация: Breeze (Общие мутации)",
    reader: "packs-src Breeze, запись kind:\"condition\" (иммунитет к suffocating); module/combat/movement-actions.mjs::_resolveFallDamage (снятие потолка высоты); module/rules/temperature-hazard.mjs + module/combat/temperature-hazard.mjs (тест на Жару/Холод + иммунитет), module/apps/environment.mjs (кнопка виджета)"
  },
  "mutation.burnedSenses": {
    label: "Реализовано частично: первый бросок — стандартный автобросок субмутации (что теряем), кнопка катает второй (что усиливаем) и применяет перманентную потерю Зрения/Слуха (реальные условия blinded/deafened), «одинаковые чувства» распознаются и НЕ применяют условие (решение ГМа, как и книга сама говорит). НЕ реализовано: потеря Касания/Нюха/Вкуса (нет механики в системе вообще); усиление ЛЮБОГО из пяти чувств («+20 и переброс провалов») — Внимательность единый Навык на все чувства (уже осознанное решение этого тикета, rules/library/conditions.mjs), нет отдельного теста, нечего усиливать выборочно",
    source: "Мутация: Burned Senses (Общие мутации)",
    reader: "module/rules/burned-senses.mjs (таблица/чистая логика); module/apps/burned-senses.mjs::resolveBurnedSenses (второй бросок + перманентное условие); packs-src Burned_Senses, запись kind:\"script\" (burnedSenses-second-roll)"
  },
  "env.coldImmune": {
    label: "Иммунитет к экстремальному холоду: тест на Холод не нужен, замок Усталости от холода снимается.",
    source: "Психосила: Cold Blood / Холодная Кровь (стр. 351)",
    reader: "module/combat/temperature-hazard.mjs::temperatureImmunity"
  },
  "env.temperatureImmune": {
    label: "Иммунитет к экстремальному холоду и жаре: тест не нужен, замки Усталости снимаются.",
    source: "Психосила: Cellular Control / Клеточный Контроль (стр. 332), выбор при касте",
    reader: "module/combat/temperature-hazard.mjs::temperatureImmunity"
  },
  "env.vacuumImmune": {
    label: "Иммунитет к высокому давлению и вакууму: тест вакуума не нужен.",
    source: "Психосила: Cellular Control / Клеточный Контроль (стр. 332), выбор при касте",
    reader: "module/rules/vacuum.mjs::vacuumApplies"
  },
  "env.noBreath": {
    label: "Обходится без кислорода: Удушье не тратит запас и не требует тестов.",
    source: "Психосила: Cellular Control / Клеточный Контроль (стр. 332), выбор при касте",
    reader: "module/combat/condition-ticks.mjs::stepSuffocationHold"
  },
  "disease.infectReroll": {
    label: "Переброс неудачного теста заражения болезнью (как лучший из двух).",
    source: "Психосила: Cellular Control / Клеточный Контроль (стр. 332), выбор при касте",
    reader: "module/rules/squat-traits.mjs::diseaseResistReroll"
  },
  "fatigue.noRunFatigue": {
    label: "Не получает Усталость от бега (Спринт два Хода подряд).",
    source: "Психосила: Cellular Control / Клеточный Контроль (стр. 332), выбор при касте",
    reader: "module/combat/movement-actions.mjs::applySprintTurnEnd"
  },
  "fatigue.halved": {
    label: "Штраф от Усталости вдвое меньше (обычно −5).",
    source: "Техночудо: Sanctus Vigour / Санктус Рвение",
    reader: "module/rules/situational.mjs::fatiguePenalty"
  },
  "fatigue.immune": {
    label: "Не получает Усталость и игнорирует её штрафы.",
    source: "Психосила: Ecstatic Oblivion / Экстатическое Забвение",
    reader: "module/sheets/tabs/conditions.mjs::fatigueChangeFields, module/rules/situational.mjs::fatiguePenalty"
  },
  "fatigue.ignorePenalty": {
    label: "Игнорирует штраф −10 от Усталости (сама Усталость копится, иммунитета к пыткам нет).",
    source: "Снаряжение: Nightmare Choir / Кошмарный Хор (Покровительство Слаанеш)",
    reader: "module/rules/situational.mjs::fatiguePenalty"
  },
  "mutation.feelsNoPain": {
    label: "Не получает штраф −10 от Усталости (module/sheets/tabs/conditions.mjs::fatiguePenalty), иммунен к Искусной Пытке (module/apps/skillful-torture.mjs — единственная реализованная в системе пытка болью). «Риск пропустить опасные ранения мимо внимания» — на усмотрение ГМа, не смоделировано (нет механики скрытых от игрока тестов).",
    source: "Мутация: Feels No Pain (Общие мутации)",
    reader: "module/sheets/tabs/conditions.mjs::fatiguePenalty, module/apps/torture.mjs::showTortureDialog (isTortureImmune)"
  },
  "mutation.majesticHorns": {
    label: "+20 социальные тесты с Хаоситами/Орками механизировано отдельной записью kind:\"testMod\" на этом же предмете. Все десять субмутаций механизированы записями на самом предмете — см. reader. Остаётся только отыгрыш: «зрение через рога» у Зрящих Рогов (обзор назад, взгляд из-за угла и над окопом) — движок токена этого не умеет, решает ГМ.",
    source: "Мутация: Majestic Horns (Общие мутации)",
    reader: "packs-src item mutation.majesticHorns: majestichorns-1-shield (equipment → forcefield «Рог-Дефлектор Однорогого» 1-50, flags.shieldHitLocations [Голова] → combat/damage.mjs::_shieldCoversLocation, 1), majestichorns-23-ap-head (kind:\"absorption\" vsSubtypeAt:head:crushing, Cor.b → combat/damage.mjs, 2-3), majestichorns-23-headbutt (профили «Укреплённые Рога» Удара головой, mutation.majesticHorns.reinforced, 2-3), majestichorns-45-natweapons/-45-deadly (4-5), majestichorns-6-social/-6-command (6, patronGod:slaanesh), majestichorns-7-horn/-7-breakoff (integralAttack «Рог Чумоноса» 1d10+X Toxic 4 и «Обломить Рог» с Проникающим; integralRating floor(cor/2); рог в ране → правило core.lodgedHorn, autoFail basedon:t степень 3, rules/lodged-horn.mjs; отрастание 3 ч блокирует sheets/attack-dialog.mjs, 7), majestichorns-8-natweapons/-8-deadly + majestichorns-8-concussive + majestichorns-8-flame (kind:\"attackProp\" name:Рога → rules/item-rules.mjs, предикат targetIsPsyker, 8), majestichorns-9-eye-ap (kind:\"armour\" armourLocation:eye → absorption.eyeBonus → combat/armor-properties.mjs, 9), majestichorns-9-no-vision-aids (запрет авточувств и визоров — rules/vision-aids.mjs → apps/effects.mjs::isItemActive, 9), majestichorns-10-crown (integralAttack «Корона Рогов», 10)"
  },
  "mutation.noRetinalDisplay": {
    label: "Ретинальный дисплей (отдельный или встроенный) пользы не даёт: прицелы «бесполезен без ретинального дисплея» не работают",
    source: "Eyes of Chaos / Глаза Хаоса (субмутация 1, Пламенные Глазницы); Eye Stalks / Глаза-Стебельки",
    reader: "module/rules/vision-aids.mjs::retinalDisplayBlocked — module/combat/weapon-mods.mjs::modWornRequirementMet (Sahara task-b65d)"
  },
  "mutation.majesticHorns.noVisionAids": {
    label: "Не может пользоваться авточувствами и визорами: Авточувства, Y-Визор, Фото-Визор, Охотничий Визор, Сонарный Визор, Визоры Рейнджера не действуют",
    source: "Majestic Horns / Зрящие Рога (Общие мутации, d100 65…67, субмутация 9); Eyes of Chaos / Глаза Хаоса (субмутация 1); Eye Stalks / Глаза-Стебельки",
    reader: "module/rules/vision-aids.mjs::visionAidsBlocked — module/apps/effects.mjs::isItemActive (вещь из перечня не активна, пока мутация на акторе)"
  },
  "mutation.majesticHorns.hornSight": {
    label: "Видит рогами как перископами: круговой обзор (обзор назад) — атака со спины по нему не Незримая, враги позади считаются видимыми (свидетели, Живой Стяг). Выглянуть рогами за угол/над окопом — описывает игрок, ГМ решает",
    source: "Majestic Horns / Зрящие Рога (Общие мутации, d100 65…67, субмутация 9)",
    reader: "module/rules/vision-aids.mjs::hornSightActive — module/rules/perception.mjs::effectiveSightAngle ← combat/facing.mjs::isOutsideDefenderView, rules/perception.mjs::perceives (wdbc-1rno.10)"
  },
  "mutation.majesticHorns.reinforced": {
    label: "Удар головой меняет профиль: +3 Dmg и кубик урона d10 (если он не лучше)",
    source: "Majestic Horns / Укреплённые Рога (Общие мутации, d100 65…67, субмутация 2-3)",
    reader: "module/sheets/attack/selection.mjs — profileOptions (requiresCapability у альт-профилей Удара головой «Укреплённые Рога» и «Unarmed Warrior + Укреплённые Рога»)"
  },
  "mutation.miasma": {
    label: "+40 выслеживанию по запаху получает ПРЕСЛЕДОВАТЕЛЬ носителя (wdbc-1rno.11; раньше запись на самом предмете давала +40 самому мутанту — наоборот книге, снята): правило core.miasmaTracking (rules/library/core.mjs) — галочка +40 к Выживанию того, кто бросает против цели с Миазмами без герметичной брони (PREDICATES.targetLacksSealedArmour). Capability покрывает ТОЛЬКО остаток: штрафы на соц. взаимодействие/Stealth без гермодоспеха — книга не даёт конкретного числа («это может давать штрафы»), ждёт решения владельца",
    source: "Мутация: Miasma (Общие мутации)",
    reader: "ЧЕРЕЗ ЗАПИСИ (справка Аудита 04.12.2026): механика — отдельными записями Конструктора на том же предмете, см. label. "
  },
  "mutation.polymath": {
    label: "+10 на тесты Крафта и Исследований — двумя путями: Мастерская Крафта (свой пакетный расчёт, не общий конвейер теста) берёт его напрямую (module/rules/craft-advantage.mjs::polymathBonus, читает module/apps/craft-workshop.mjs::_rollShift); обычный ручной бросок Навыка группы Ремесло (Trade) — записью kind:\"testMod\" (skillKey:trade) на этом же предмете; на Запретные Знания вне Мастерской бонус НЕ действует (решение владельца 04.10.2026, выравнивание с Инновацией). Крит на тесте Ремесла — 1d5 Усталости + доп. тест немедленно — смоделирован двумя путями: для ручного (запись kind:\"script\" со scriptTrigger:critSuccess, wdbc-1rno) и в Мастерской Крафта (task-b6b8: craft-advantage.mjs::polymathCrit + craft-workshop.mjs::_rollShift — 1d5 Усталости через addFatigue и сразу вторая смена того же проекта, цепочка не длиннее POLYMATH_CHAIN_MAX = 5 смен; если проект закрылся этой сменой или мастер потерял сознание — второй смены нет). Capability покрывает только нарративный остаток без чисел: определение дистанций/пропорций на глаз, точное воспроизведение чертежей по разобранному механизму",
    source: "Мутация: Polymath (Общие мутации)",
    reader: "module/rules/craft-advantage.mjs::polymathBonus/polymathCrit, module/apps/craft-workshop.mjs (Мастерская); packs-src testMod/script записи (ручной бросок Ремесла)"
  },
  "mutation.soulSeer": {
    label: "Реализовано (wdbc-1rno): кнопка kind:\"script\" (без троттла/цены — видение постоянное, не разовый ресурс) выводит в чат список актёров в радиусе 10м, распознанных как человек/дух машины/демон (типы character/vehicle/daemon+demonPrince), сквозь преграды — LOS через стены в системе не реализован вообще ни для чего, обычный радиус и есть «сквозь преграды», доп. код не нужен. Штраф «мешает читать мимику/детали, особенно на сильных псайкерах» — ЧЕСТНО не смоделирован: книга не даёт формулы (только направление усиления у сильных псайкеров, без числа) — придумывать её было бы моей выдумкой, не книжным правилом.",
    source: "Мутация: Soul-Seer (Общие мутации)",
    reader: "module/apps/soul-seer.mjs::useSoulSeer, module/rules/soul-seer.mjs (soulSeerCategory)"
  },

  // ── Общие мутации, партия 3 (wdbc-1rno) — заглушка данными, reader пуст сознательно ──
  "mutation.illusionOfNormality": {
    label: "Игнорируется наблюдателями как мутант, оружие/броня не привлекают внимания; активная поддерживаемая иллюзия, засекается Пси-чутьём (+5 за каждую прочую мутацию), псайкеры видят сквозь неё тестом W+0 (раз за бой/сцену)",
    source: "Мутация: Illusion of Normality (Общие мутации)",
    reader: "module/apps/illusion-of-normality.mjs illusionOfNormalityHtml()/attemptNoticeIllusion()/attemptSeeThroughIllusion()"
  },

  // ── Общие мутации, партия 4 (wdbc-1rno, ревизия по запросу координатора) —
  // заглушка данными, reader пуст сознательно ──
  // wdbc-5inv: штраф −10 к тестам Навыков автоматизирован (rules/addiction.mjs,
  // трекер утоления на вкладке ТЕЛО/Эффекты) — эта запись теперь только маркер
  // «мутация есть», сам штраф читает предмет напрямую, не capability-реестр.
  "mutation.addiction": {
    label: "Штраф −10 к тестам Навыков (не Характеристик), пока Зависимость не утолена — автоматизировано трекером на листе (system.dependency, rules/addiction.mjs; галочка «Зависимость» в общем конвейере теста, resolve-test.mjs scope anySkill). 13 субмутаций определяют предмет зависимости (еда/яд/кровь врага и т.п.) — сам акт утоления остаётся отыгрышем, не автоматизирован",
    source: "Мутация: Addiction (Общие мутации)",
    reader: "module/rules/addiction.mjs (addictionPenaltyRules/rules/sources.mjs — общий конвейер теста), module/sheets/sheet-helpers.mjs+tabs/body.mjs (трекер и кнопка «Утолить» на вкладке ТЕЛО); apps/addiction.mjs — панель и кнопка «Утолить» на листе самой Мутации"
  },
  "mutation.addiction.xenosLore": {
    label: "Субмутация 4 (Прах ксеноса). Реализовано (wdbc-1rno.12): кнопка «Утолить» спрашивает вид ксеносов (решает ГМ) и, если у персонажа нет Forbidden Lore (Xenos (этот вид)) ни на каком ранге, выдаёт её на +0.",
    source: "Мутация: Addiction, субмутация 4 (Общие мутации)",
    reader: "module/apps/addiction.mjs — useSatisfyAddiction; module/rules/addiction.mjs — knowsXenosSpecies"
  },
  "mutation.addiction.radioactive": {
    label: "Субмутация 11 (Радиоактивное). Реализовано (wdbc-1rno.13): иммунитет к Состоянию Радиации — запись kind:condition immunity на самом предмете (та же, что у Дара Облучённый), с гейтом субмутации 11. «Брать и жевать раскалённые стержни без вреда» и «определять радиоактивное на глаз» — описательно, числа в книге нет.",
    source: "Мутация: Addiction, субмутация 11 (Общие мутации)",
    reader: "packs-src/mutations/Общие_мутации/Addiction___Зависимость (entry addiction-radioactive-immunity) → rules/condition-guards.mjs"
  },
  "mutation.addiction.soulStone": {
    label: "Субмутация 12 (Камень Душ). Реализовано (wdbc-1rno.14): кнопка «Утолить» бросает 1d5 и возвращает столько Очков Бесчестия (не выше максимума), зависимость утолена на год. Заодно субмутация 10 (Живая плоть): при подаче в присутствии жертвы — на 10 дней (вопрос в окне).",
    source: "Мутация: Addiction, субмутация 12 (Общие мутации)",
    reader: "module/apps/addiction.mjs — useSatisfyAddiction; module/rules/addiction.mjs — addictionSatisfiedDays/addictionSatisfiedStamp"
  },
  "mutation.beastman": {
    label: "Реализована (wdbc-1rno) выдача 6 из 10 книжных Трейтов расы Зверолюда — прямые kind:\"trait\"-гранты по имени (Bite/Укус, Digitigrade/Двусоставный, Natural Weapons/Естественное Оружие, Unnatural Strength/Сверхъестественная Сила, Unnatural Toughness/Сверхъестественная Стойкость, Cloven One/Копытный). Bite и Natural Weapons — те же описательные Трейты без отдельного оружия-профиля, что и у нативных Зверолюдов через расовый чарген (не новый пробел этой мутации, паритет с расой). НЕ реализовано намеренно: 4 названных исключения (The Quick and The Dead/Fast Learner/Aversion to Order/Stepchildren of the Gods) книга явно запрещает — правильно не выдавать; понижение уже вложенных Навыков групп Lore/Trade на ступень (до мин. +0) требует перебора СПЕЦИАЛИЗАЦИЙ актора и правки уже установленных рангов — риск испортить данные персонажа при ошибке в этой логике выше пользы точечного скрипта, оставлено честным текстом; «становится полноценным Зверолюдом» (субрасы, дети) — статус персонажа, не число",
    source: "Мутация: Beastman (Общие мутации)",
    reader: "packs-src/mutations/Общие_мутации/Beastman___Зверолюд_Us9zsnoINwwU1iku.json (entries beastman-bite/beastman-digitigrade/beastman-natural-weapons/beastman-unnatural-s/beastman-unnatural-t/beastman-cloven-one)"
  },
  "mutation.blessedFits": {
    label: "Реализовано для теста Навыка/Характеристики: переброс за Очко Бесчестия (hooks.mjs::btnReroll), переброшенный тест всё равно провален — Оглушение на 1 Раунд, естественный декремент до 0 (полный Раунд в Оглушении) возвращает Очко. НЕ реализовано: переброс АТАКИ — тот повторяет _executeAttackRoll целиком (1700+ строк, без возврата исхода наружу), тот же честный предел, что фиксирует rules/eye-of-envy.mjs для своей находки",
    source: "Мутация: Blessed Fits (Общие мутации)",
    reader: "module/rules/blessed-fits.mjs (константы/чистая логика возврата); module/hooks.mjs::btnReroll (триггер Оглушения); module/combat/condition-ticks.mjs::processConditionTurnStart (возврат Очка на естественном декременте)"
  },
  "mutation.bloodReplacement": {
    label: "Иммунитет к смерти от Кровотечения (бросок Кровотечения не убивает); Ранение на непоглощённом I/R/X — карточка с текстом субмутации и задетыми в 2 м, у Дыма кнопка зоны Дыма 4 м; Дым — свой дым не мешает зрению/атакам; Магма — без теста Жары/Холода. Броски задетых (597-r6): Свет/Феромоны — кнопки Blinding (4)/Hallucinogenic (1) на каждого, Алкоголь/Личинки/Кислота — кнопка «Броски задетых», Магма/Варп — бросок шаблона и кнопки урона, Варп — метка −5 против психосил до конца боя. Пассивы — отдельными записями ниже; за столом: «слегка пьян» Алкоголя, свечение Света, Память (wdbc-1rno.15)",
    source: "Мутация: Blood Replacement (Общие мутации)",
    reader: "module/rules/blood-replacement.mjs (bloodWoundFor/bloodSmokeSight/bloodReplacementItem) ← combat/blood-replacement.mjs::maybePostBloodWound (combat/damage.mjs), combat/condition-ticks.mjs (смерть от Кровотечения), rules/vision-penalty-immunity.mjs + rules/perception.mjs (Дым), combat/temperature-hazard.mjs (Магма)"
  },
  "mutation.bloodReplacement.larvae": {
    label: "Субмутация «Личинки»: рукопашное оружие, пробившее броню носителя (непоглощённый урон), теряет 1 ступень Качества до починки; ниже Poor.Q — бесполезно (строкой)",
    source: "Мутация: Blood Replacement / Замена Крови (Общие мутации), субмутация 7 — 597-r6",
    reader: "module/combat/blood-replacement.mjs::larvaeCorrode ← combat/damage.mjs applyDamageToActor (melee, netDamage > 0)"
  },
  "mutation.bloodReplacement.warpSuccess": {
    label: "Субмутация «Варп»: +1 Успех на успешные психотесты и ритуалы",
    source: "Мутация: Blood Replacement / Замена Крови (Общие мутации), субмутация 9 — 597-r6",
    reader: "module/sheets/tabs/psychic.mjs (манифестация), module/apps/ritual-cast.mjs::castRitual"
  },
  "mutation.bloodReplacement.acidPurge": {
    label: "Субмутация «Кислота»: Crippling и Piercing (crippledWounds, piercingWounds) снимаются в конце Хода носителя",
    source: "Мутация: Blood Replacement / Замена Крови (Общие мутации), субмутация 10 — 597-r6",
    reader: "module/combat/condition-ticks.mjs::processConditionTurnEnd"
  },
  "mutation.bloodReplacement.mercuryReaction": {
    label: "Субмутация «Ртуть»: непоглощённый I/R/X урон отмечает раненую часть тела — иммунна к E(Ls), но проводит ток (noEnergy) до конца боя",
    source: "Мутация: Blood Replacement / Замена Крови (Общие мутации), субмутация 2 «Ртуть» — подключено контентным проходом wdbc-q0q8 11.09.2026",
    reader: "module/combat/mercury-reaction.mjs — вызывается из combat/damage.mjs applyDamageToActor при netDamage > 0"
  },
  "mutation.burningBody": {
    label: "Иммунитет к экстремальным температурам/Горению (подавляемо тестом W+0 на 1 час); рукопашные атакующие в Rng 0-1/Захвате — A+0 или 1d10 E(Fl) Dmg; 10 субмутаций варьируют профиль пламени. Реализовано: иммунитеты к Горению (weaponPropertyImmunity.flame, wdbc-plsf) и к Жаре/Холоду; кнопка «Подавить пламя» (W+0 → флаг selfSuppressed на мутации, isItemActive гасит её вместе с иммунитетами на 1 час, «Вернуть пламя» — свободным действием, по истечении часа — ГМ-хук updateWorldTime); ответное пламя на карточке атаки (тест A+0 атакующего бросается сразу, провал — кнопка 1d10 E(Fl) Pen 0); автопопадание противнику в Борьбе в начале его Хода; субмутации «2-3» Tearing, «8» 2d10/3d10 vs псайкер, «9» подсказка +1 Порчи (wdbc-1rno.16). НЕ автоматизировано: Tainted (движок урона свойство не читает), «1» ½ бонуса Прицеливания, «4-5» Flame оружию, «7» облако Душащего Газа 1 м; «6»/«10» — описательные",
    source: "Мутация: Burning Body (Общие мутации)",
    reader: "module/combat/burning-body.mjs (suppressBurningBody/restoreBurningBody/burningExpiryTick, burningRetaliationHtml — из combat/attack.mjs рядом со встречной атакой, burningGrappleTurnStart — hooks.mjs updateCombat), rules/burning-body.mjs (профиль пламени по субмутации), apps/effects.mjs::isItemActive (selfSuppressed), module/combat/temperature-hazard.mjs::rollTempHazardTest (иммунитет к Жаре/Холоду)"
  },
  "mutation.carapace.adaptation": {
    label: "Субмутация «Адаптация»: непоглощённый урон отмечает вид урона этой атаки, +1 к Поглощению этого вида до конца боя, до потолка Cor.b",
    source: "Мутация: Carapace / Панцирь (Общие мутации), субмутация 10 «Адаптация» — подключено контентным проходом wdbc-q0q8 11.09.2026",
    reader: "module/combat/adaptation.mjs — вызывается из combat/damage.mjs applyDamageToActor при netDamage > 0"
  },
  "mutation.centaur": {
    label: "Нижняя половина тела заменяется телом животного по субмутации (10 вариантов — Multiple Arms/Quadruped/Natural Weapons/Таланты и др.), сама база не даёт эффекта без субмутации — не автоматизировано",
    source: "Мутация: Centaur (Общие мутации)",
    reader: ""
  },
  "mutation.cyclops": {
    label: "−5 тесты зрения механизировано отдельной записью kind:\"testMod\" (skillKey:awareness) на этом же предмете — единственный подходящий навык в списке, косвенно подтверждён прецедентом Eyes of Chaos (тоже Awareness для глазного эффекта). Capability покрывает ТОЛЬКО остаток: автопровал измерения дистанции на глаз; доп. шанс Избегания от атак, способных опустить Раны до −7 и ниже (даже от внезапных, дважды при известной атаке); по решению ГМа W-тест на потерю полудействия от видений — не смоделированы",
    source: "Мутация: Cyclops (Общие мутации)",
    reader: "ЧЕРЕЗ ЗАПИСИ (справка Аудита 04.12.2026): механика — отдельными записями Конструктора на том же предмете, см. label. "
  },
  "mutation.desiccated": {
    label: "Штраф от Усталости −20 вместо −10 — смоделировано (module/sheets/tabs/conditions.mjs::fatiguePenalty). Соц./ментальный штраф «в присутствии еды» не смоделирован — «присутствие еды» не детектируется программно.",
    source: "Мутация: Desiccated (Общие мутации)",
    reader: "module/sheets/tabs/conditions.mjs::fatiguePenalty"
  },
  "mutation.giftOfTongues": {
    label: "+20 все социальные тесты механизировано отдельной записью kind:\"testMod\" (modScope:social) на этом же предмете — book-текст: «получает +20 на все тесты социального взаимодействия» (без сужения до провокации, это лишь цель по тексту). Capability покрывает ТОЛЬКО остаток: понимает любую речь/язык жестов душ-носителей, отвечает только оскорблениями на их языке — не смоделировано",
    source: "Мутация: Gift of Tongues (Общие мутации)",
    reader: "ЧЕРЕЗ ЗАПИСИ (справка Аудита 04.12.2026): механика — отдельными записями Конструктора на том же предмете, см. label. "
  },
  "mutation.handOfDeath": {
    label: "Генерация боеприпасов из метаболизма (Rld×2 для нестандартных), одной рукой даже с двуручным, только Стандартный Хват в рукопашной — не автоматизировано: система хватов/расходуемых ресурсов не даёт точки входа под конкретный предмет (wdbc-hftn). Сама капабилити НЕ читается кодом — реализация идёт кнопкой на листе Мутации, не через движок правил.",
    source: "Мутация: Hand of Death (Общие мутации)",
    reader: "module/apps/hand-of-death.mjs — кнопка на листе Мутации (+10 WS/BS и Reinforced оружию, Баланс до 0, +10 AP выбранной руке)"
  },
  "mutation.headless": {
    label: "Реализовано (wdbc-1rno.20): угол обзора 120° (facing «Скрытной Атаки» — атака вне сектора сама Незримая), попадания в «Голову», «Глаз (Голова)» и «Сочленение / Шея» (решение владельца 26.09) приходятся в Торс при применении урона; −2 Инициативы — отдельная запись kind:characteristic (wdbc-v9a7); карточка атаки до выбора цели показывает исходную «Голову».",
    source: "Мутация: Headless (Общие мутации)",
    reader: "module/rules/headless.mjs — combat/facing.mjs::isOutsideDefenderView, combat/damage.mjs::applyDamageToActor"
  },
  "mutation.heartOfSteel": {
    label: "4 god-гейтнутые субмутации (доп. −1 против конкретных типов целей) не реализованы — тесту Страха неоткуда взять категорию источника (wdbc-tsz6)",
    source: "Мутация: Heart of Steel (Общие мутации)",
    reader: "module/combat/fear.mjs — _executeFearRoll → module/rules/fear-ignore.mjs::fearIgnore (базовый эффект: все воспринимаемые рейтинги Страха на 1 меньше, игнорируются на 0 или пределе Бесчестия; не действует против Страха, который нельзя игнорировать — Затронутый Варпом 1)"
  },
  "mutation.infernalWill": {
    label: "Реализовано (wdbc-1rno.22): иммунитет к Страху — отдельной записью на этом же предмете (fear.immune, wdbc-m7we). Эта Возможность — остаток: тест Навыка (обычного или группового, не Характеристики) провален на 4+ Провала, кроме Крит. Провала, — бросок по таблице Шока 1d100 + 10×(Провалы−1) сам, строка применяется сама; Неделимый (и без Покровителя) снижает итог на ½Cor (окр.▲), Покровитель-Бог — на полный Cor, если Навык дружественный (Навык его Бога или Common Lore/Trade), иначе без снижения; итог ≤0 — Шока нет; Infamy не вычитается (решения владельца 02.10.2026). НЕ сделано: тесты Навыков, идущие не через общий исход теста (свои окна атаки, Техночудес, Крафта и т.п.), бросок Шока не вызывают; переброс теста за Очко с карточки (hooks.mjs, «Переброс за Очко»): у теста с листа последствия считаются по новому броску (rules/kind-outcome.mjs::rerollFailConsequences, Sahara failundo) — прежний Шок снимается, новый на 4+ Провала бросается заново; у карточки без флага теста (не с листа) — по-старому: провалился снова — прежний Шок остаётся, новый не бросается; доп. Провалы правил (failDegMod) переброс не учитывает; провал, засчитанный успехом после карточки (Очко Бесчестия → Успех у Змеиного Языка и подобных, «+10» за Очко, Хирургия Легиона, Мастерство), Шок снимает (откат лежит во флаге карточки теста с листа и верховой карточки, rules/fail-undo.mjs, task-e30b); тесты Демона, Командования Отряда и Расстройств флага отката не пишут — там Шок останется; делегированный тест, брошенный чужим игроком, Шок не накладывает (нет прав на актора, ошибка только в консоли)",
    source: "Мутация: Infernal Will (Общие мутации)",
    reader: "module/rules/fail-degree-triggers.mjs (общий триггер «N+ Провала», FAIL_DEGREE_TRIGGERS); module/rules/kind-outcome.mjs::resolveKindOutcome; module/combat/fear.mjs::rollInfernalWillShock; module/rules/infernal-will.mjs::infernalWillReduction"
  },
  // «Любой Навык до +30 + Талант Mastery» (первая половина правила) закрыта
  // wdbc-2n5t БЕЗ этой capability — отдельной декларативной записью
  // kind:"skill", specKey:"__choice_any__" + grantsMastery:true (см.
  // module/apps/mechanics.mjs::resolveEntrySpecChoice/applyMechEntry). Эта
  // запись держит ВТОРУЮ половину — 1d10 при трате Очка (wdbc-1rno.23).
  "mutation.knowledgeOfAges": {
    label: "Реализовано (wdbc-1rno.23): после траты своего Очка Бесчестия на «Усиление»/«Успех»/«Переброс» в карточке появляется кнопка «бросить 1d10» (книга: «может бросить» — не обязательно): 9-10 — Очко возвращается (во временный запас с прежним источником, если списано оттуда), 1 — Ступор на 1 Раунд (иммунитет гасит). Меню Очков на карточке теста (переброс, +10) — кнопка только на тест добытого Навыка; полоса Бесчестия на листе (тест неизвестен) — кнопка с названием Навыка, решает игрок. «Добытый Навык» восстанавливается по Таланту Mastery, выданному мутацией (grantedByItem + aptSource). Только Очки Бесчестия (Хаосит, Демон-Принц) — трата Очка Судьбы/Боли кнопку не даёт. НЕ покрыто: Очко Чемпиона (Вдохновляющее Присутствие) — не своё; переброс/+10 атаки — атака не тест Навыка; Mastery на этот Навык был ДО мутации (второй не создаётся, привязки нет) — кнопка тогда на тест любого Навыка",
    source: "Мутация: Knowledge of Ages (Общие мутации)",
    reader: "module/rules/knowledge-of-ages.mjs (исход 1d10, опознание Навыка); module/apps/knowledge-of-ages.mjs::knowledgeOfAgesButtonHtml/rollKnowledgeOfAges; module/hooks.mjs::_attachFateContextMenu (переброс и +10 теста Навыка); module/apps/infamy-points.mjs::spendInfamy (полоса Бесчестия)"
  },
  "mutation.multipleEyes": {
    label: "10 субмутаций (when.submutations). Реализованы 3 из 10 (wdbc-1rno): суб.2 «Фасетчатые Глаза» — testMod Awareness+20 (честная подпись «полагающиеся на зрение», не любой тест — тот же приём, что у Countenance-серии; угол Караула вдвое и снижение штрафа −50→−30 за попадание в глаза НЕ смоделированы — своей hit-локации «глаза», отдельной от головы, в системе нет); суб.3 «Паучьи Глаза» — Талант Independent Targeting (круговой обзор — не число, честно остаётся текстом); суб.5 «Обычные» — 2 testMod Awareness (+10 общий тест зрения / +20 определение расстояний и размеров, не складываются — игрок отмечает применимый). Остальные 7 не смоделированы: суб.1 Navigate(Warp)-пилотирование корабля через Варп (иная подсистема — Навигация корабля, не боевой Awareness), суб.4/6/7/8/9/10 — целевые/активные способности без готового вида записи (нож-самоповреждение → временный доп. глаз, яд-Вектор, оружие-глаз по факту убийства, орбитальные глаза и т.п.)",
    source: "Мутация: Multiple Eyes (Общие мутации)",
    reader: "packs-src/mutations/Общие_мутации/Multiple_Eyes___Множественные_Глаза_QNkitLzwFw8vE4Gn.json (entries multipleEyes-sub2-awareness/multipleEyes-sub3-talent/multipleEyes-sub5-vision/multipleEyes-sub5-distance)"
  },
  "mutation.organOfChaos": {
    label: "Реализовано (wdbc-1rno): книга не даёт формулы (характеристику/малую способность решает ГМ на КАЖДУЮ выдачу, не формула) — кнопка «Настроить орган» на конкретном экземпляре предмета у конкретного персонажа: диалог выбора Характеристики пишет реальную запись kind:\"characteristic\" (field:\"bonus\", value:1 — Unnatural X(+1), тот же вид записи, что и везде в системе), малая способность (свободный текст, книга не даёт для неё общей формулы) — в system.notes предмета. Тот же приём выбора-при-выдаче, что apps/hand-of-khorne.mjs::setApEntry (найти-или-создать запись по фиксированному id).",
    source: "Мутация: Organ of Chaos (Общие мутации)",
    reader: "module/apps/organ-of-chaos.mjs::useOrganOfChaos/organOfChaosButtonHtml, sheets/item-sheet.mjs (.organ-of-chaos-btn), templates/item/parts/mutation.hbs"
  },
  "mutation.shieldOfPurity": {
    label: "СНЯТА С ПРЕДМЕТА (wdbc-m7we). Иммунитет к Горению и свойству Corrosive полностью реализован двумя отдельными записями на том же предмете (weaponPropertyImmunity.flame + weaponPropertyImmunity.corrosive, wdbc-plsf), а эта была исторической заглушкой и ничего сверх них не читала — то есть панель показывала лишнюю строку «вручную» у того, что и так считается само. Имя оставлено в реестре, чтобы старая запись в чужом мире опозналась, а не ругалась неизвестным ключом",
    source: "Мутация: Shield of Purity (Общие мутации)",
    reader: "ЧЕРЕЗ ЗАПИСИ (справка Аудита 04.12.2026): механика — отдельными записями Конструктора на том же предмете, см. label. "
  },
  "mutation.strangeInvulnerability": {
    label: "Целиком в субмутациях, база сама не даёт эффекта. Работают (записи на предмете): 0 Предначертание, 2 Око Бури, 3 Упругий, 4 Пуленепробиваемый, 5 Текучая Плоть, 6 Щит Тщеславия — взрывы/спреи (очереди и рукопашные, разделённые между целями, — нет: атака одноцелевая), 9 Марионетка — варп-оружие и Выжигание Души (Одержимость и Телепатия — нет), 7 Необъятный (Захват по персонажу — без теста, он сам держит атакующего; Размер атакующего+1; «Перехватить Контроль» проваливается сам; трейт Amorphous НЕ выдаётся — у самого трейта читателя нет), 10 Бич Чемпионов, 11 Антиприцел (wdbc-1rno.24), 1 Щит Наготы (mutation.strangeInvulnerability.nakedShield), 8 Пожиратель Пламени (mutation.strangeInvulnerability.flameEater).",
    source: "Мутация: Strange Invulnerability (Общие мутации)",
    reader: "через записи субмутаций на предмете (mutation.strangeInvulnerability.* , weaponPropertyImmunity.*, damageImmunity.*, soulBurnImmunity, attack.antiAim)"
  },
  "mutation.strangeInvulnerability.predestined": {
    label: "Предначертание: атаки персонажа выпавшего пола (1d2 — бросается сам при первом ударе атакующего с полом и запоминается на мутации) не опускают Раны ниже половины максимума (окр.▲), уже ниже половины — отскакивают. Пол атакующего — «Телосложение» листа (муж./жен.); «Другое» и актор без этого поля (Демон, Орда, Техника) — не попадают. ВНИМАНИЕ: у Персонажа/Миньона/Принца Демонов поле по умолчанию «Мужской». В бестиарии звери, скакуны и Медуза — «Другое», Кровавая Невеста — «Женский»; остальные 18 гуманоидов (Культисты, слуги, Сибарит, Мандрак и т.п. — книга пол не называет) — «Мужской» по умолчанию, их пол ГМ правит вручную. Урон без карточки атаки (атакующий неизвестен) не режется",
    source: "Мутация: Strange Invulnerability, субмутация 0 (wdbc-1rno.24)",
    reader: "module/combat/strange-invulnerability.mjs::applyPredestined (combat/damage.mjs::applyDamageToActor, после минимума Экстремального Урона, до Плакальщика; при приёме Оглушить не действует) + module/rules/strange-invulnerability.mjs"
  },
  "mutation.strangeInvulnerability.vast": {
    label: "Необъятный: попытка взять персонажа в Захват (Приём «Захват», попадание) не открывает встречный тест — персонаж сам держит атакующего (Атакующий Борьбы — персонаж, пойманный — Цель). Размер персонажа на время Захвата — Размер атакующего + 1 (не ниже собственного; Размер без SPD). «Перехватить Контроль» у пойманного проваливается сам (тратит Полное действие, без броска); Вырваться/Выкрутиться — обычными тестами. Конец Захвата (выбрался, отпущен) возвращает форму. Выведенный из строя персонаж (Оглушён, в Ступоре, Беспомощен, Без сознания) не обволакивает: автозахвата нет, попытка идёт обычным встречным тестом (решение владельца 30.10.2026). НЕ смоделировано: Трейт Amorphous (SPD пешком ÷2, иммунитет к путам, авто-победа при высвобождении) — у самого трейта в системе нет читателя (trait.amorphous), поэтому «выдать» его нечем",
    source: "Мутация: Strange Invulnerability, субмутация 7 (wdbc-1rno.24)",
    reader: "module/combat/grapple.mjs::applyGrappleOnHit → _resolveVastGrab (автозахват; флаг vastGrappleSize), grappleTakeoverAutoFails/attemptTakeover (showGrappleDialog: «Перехватить Контроль»), grappleClearFields (форма возвращается с концом Захвата) + module/rules/character/movement.mjs::prepareMovementDerived (sizeTotal) + module/rules/strange-invulnerability.mjs::vastGrappleSize/vastSizeBonus/vastCanEnvelop"
  },
  "mutation.strangeInvulnerability.nakedShield": {
    label: "Щит Наготы: попадание, не пробившее носимую броню этой части тела (обычная проверка пробития, стр. 42), отскакивает — урон 0, без минимума Экстремального Урона. Без носимой брони на этой части тела не действует; одежда без AP системой не ведётся — не в счёт. Варп-оружие и «игнорирует броню» броню не проверяют — урон как обычно (решение Сергея 04.12.2026, вариант А)",
    source: "Мутация: Strange Invulnerability, субмутация 1 (core стр. 448)",
    reader: "module/combat/strange-invulnerability.mjs::applyNakedShield (combat/damage.mjs::applyDamageToActor, после Предначертания) + module/rules/strange-invulnerability.mjs::nakedShieldStops"
  },
  "mutation.strangeInvulnerability.flameEater": {
    label: "Пожиратель Пламени: кнопка «🔥 Пожрать пламя» на карточке стрелковой атаки с E Dmg (и Спрея) — Реакция выбранного токена; до конца Раунда стрелковые E-попадания по нему и по целям в 3 м, кроме атак со спины (вне передних 180°), втягиваются — урона нет, копятся самые мощные Dmg (по среднему формулы оружия) и Pen (отдельно). С начала его Хода после Раунда пожирания — оружие «Выпущенное пламя» (Rng 30, S, Spray, накопленные Dmg/Pen); выстрел снимает заряд, оружие убирается в начале следующего Хода. Пока заряд не выпущен, пожирать снова нельзя. Не моделируется: «Полное действие» выстрела — подсказкой в описании оружия",
    source: "Мутация: Strange Invulnerability, субмутация 8 (core стр. 448)",
    reader: "module/combat/flame-eater.mjs (startFlameEating ← hooks.mjs .wh-flame-eater-btn из attack-card.mjs::flameEaterSection; flameEaterIntercept ← combat/damage.mjs::applyDamageToActor; flameEaterTurnStart ← hooks.mjs начало Хода; flameEaterFired ← combat/attack.mjs) + module/rules/flame-eater.mjs"
  },
  "mutation.strangeInvulnerability.scourgeOfChampions": {
    label: "Бич Чемпионов: враг, уже нанёсший непоглощённый урон в этом бою, наносит не больше 1 непоглощённого урона с попадания. «Этот бой» — активный бой трекера (без трекера не действует); враг — конкретный атакующий из карточки атаки",
    source: "Мутация: Strange Invulnerability, субмутация 10 (wdbc-1rno.24)",
    reader: "module/combat/strange-invulnerability.mjs::scourgeOfChampionsCap/recordScourgeOfChampions (combat/damage.mjs::applyDamageToActor: потолок — после минимума Экстремального Урона, запись врага — перед списанием Ран) + module/rules/strange-invulnerability.mjs"
  },
  "mutation.strangeTongue": {
    label: "10 субмутаций (when.submutations, тот же приём, что у Tentacle/Щупальце). Реализованы 2 из 10 (wdbc-1rno): суб.6 «Щупальце» — Трейт Multiple Arms(+1) + testMod Athletics+10 (честная подпись «не любой тест Athletics», игрок сам решает применимость — тот же принцип, что у Countenance-серии); суб.8 «Зубастый» — kind:\"integralAttack\" на новый предмет-оружие Toothy Tongue/Зубастый Язык (1d5 Rending, Pen 0). Остальные 8 не смоделированы: суб.1 Parasite (Трейт есть в паке, но «не может говорить, пока...» — состояние-переключатель без готового вида записи), суб.2-3 нюх (условие «активно принюхивается» не гейтится), суб.4-5 подтягивание предмета языком (утилитарное действие без числа для боя), суб.7 яд на 3 атаки (счётчик зарядов не поддержан ни одним видом записи), суб.9 огнемётная стрелковая атака (аналог Ranged Attack/Стрелковая Атака, не заведена — кандидат на будущий заход), суб.10 высасывание крови у Оглушённого/Беспомощного в Захвате (целевой скрипт, не начат)",
    source: "Мутация: Strange Tongue (Общие мутации)",
    reader: "packs-src/mutations/Общие_мутации/Strange_Tongue___Странный_Язык_7cchLXBNvN31QfzY.json (entries strangeTongue-sub6-arm/strangeTongue-sub6-grapple/strangeTongue-sub8-bite) + packs-src/weapons/Интегральные_атаки/Toothy_Tongue___Зубастый_Язык_sTn9BiteFangXq2K.json"
  },
  "mutation.synesthesia": {
    label: "−20 его соц. взаимодействия/Командование — kind:\"testMod\", modScope:\"social\". −20 Scrutiny ПРОТИВ персонажа — теперь тоже смоделировано (wdbc-1rno, module/rules/library/synesthesia.mjs, источник \"synesthesia\") — ctx.targetActor доехал до обычных тестов Навыка (module/sheets/actor-sheet.mjs::_showSkillRollDialog). −10 доп. на Избирательные атаки по персонажу — НЕ смоделировано: Избирательная атака выбирается в attack-dialog.mjs уже ПОСЛЕ отрисовки галочек правил (аим-дропдаун читается на кнопке «Бросок»), общий реестр туда не успевает — нужна отдельная точка внутри attack-dialog.mjs. Штраф Stealth — на усмотрение ГМа, книга не даёт числа.",
    source: "Мутация: Synesthesia (Общие мутации)",
    reader: "packs-src/mutations/Общие_мутации/Synesthesia..., kind:\"testMod\"; module/rules/library/synesthesia.mjs"
  },
  "mutation.tentacle": {
    label: "+20 на приём Захват, на 5 тестов Борьбы (Заломить/Пересилить/Вырваться/Выкрутиться/Перехватить Контроль) и на Укус (тоже настоящий тест WS/BS); Сжать/Хруст броска не делают вовсе (первое — штраф без теста, второе — автопопадание по книге); Метнуть/Замахнуться не реализовано роллом вообще (отдельный пробел); растяжение до 4м/узкие места — флейвор. Из 8 строк таблицы (не 10 — «d10» даёт диапазоны 2-3/4-5, реальных строк 8, см. doombc-submutations) субмутации 2-3 (Natural Armour 3) и 8 (+10 S, Unnatural S+2) заведены Механикой самого предмета (packs-src); 1 (растяжение до 15м + подъём союзника) получила флаг-заглушку про запас (mutation.tentacle.longReach, wdbc-nc8q) — числового бонуса нет, действие целиком за ГМом; 4-5 «С Присосками» (wdbc-egll) — «нельзя выбить/вырвать» через переиспользуемую capability combat.cannotBeDisarmed (см. эту запись отдельно), «+30 Карабканье» через новый scopeTarget «climbing» (item-rules.mjs/resolve-test.mjs), подхватывается module/combat/movement-actions.mjs::showClimbDialog — тот же scope пригоден и для идентичных бонусов Wings/Крылья и Tail/Хвост, их субмутации им пока не заведены; 9 «Изменчивое» (wdbc-2ynk) — форма руки/щупальца переключается кнопкой на листе предмета (не через capabilityKey — своя пара флаг+UI, module/apps/tentacle-hand-form.mjs), цена спишет module/combat/capability-cost.mjs, бонус +20 на приём Захват гасится, пока предмет в форме руки; 10 (Отделяемое, wdbc-1f5j) реализована напрямую в grapple.mjs (асимметричный выход из Захвата + информационный таймер регенерации 3ч через rules/cooldown.mjs) — без записи в этом реестре, читает item.system.submutation.label напрямую, не hasRuleFlag. Субмутации 6 (Ловкое) и 7 (Токсичное) частично: безоружная атака щупальцем выдаётся отдельным предметом kind:\"integralAttack\" (Flexible Tentacle/Toxic Tentacle, packs-src/weapons/Интегральные_атаки), when.submutations гейтит по броску; charm/interrogate +20 субмутации 6 механизированы полностью (wdbc-1j2h). Заломить (grapple.mjs) с wdbc-tj0p умеет наносить реальный урон (ignoreArmour), но Corrosive/Toxic щупальца к нему не подключены — нет способа отличить программно «использовал именно щупальце» от «использовал обычную руку» в общем приёме Борьбы. Все 8 строк таблицы теперь так или иначе заведены.",
    source: "Мутация: Tentacle (Общие мутации)",
    reader: "module/sheets/attack-dialog.mjs — resolveSelection (+20 на приём Захват, maneuverKey===\"grapple\", гасится tentacleBonusSuppressed при субмутации 9 в форме руки); module/combat/grapple.mjs — tentacleTechDef (+20 на 5 тестов Борьбы), _doBite (+20 на Укус), detachableTentacle/isDetachedGrapple (субмутация 10); субмутация 4-5 — combat.cannotBeDisarmed + scopeTarget climbing (см. отдельные записи)"
  },
  "mutation.tentacle.longReach": {
    label: "Субмутация 1 «Длинное» — щупальце растягивается до 15 м и полным действием может поднять персонажа на свою длину, если тот найдёт за что зацепиться; чисто ситуативное действие ГМа, числового эффекта нет — флаг заведён про запас для будущего читателя",
    source: "Мутация: Tentacle, субмутация 1 (Общие мутации)",
    reader: ""
  },
  "mutation.vampiricDependency": {
    label: "10 субмутаций определяют способ утоления и сопутствующий бонус (сердце/печень/кровь и т.п.) — сам акт утоления остаётся отыгрышем, не автоматизирован (нет bd)",
    source: "Мутация: Vampiric Dependency (Общие мутации)",
    reader: "module/rules/vampiric-dependency.mjs — тест T+0 (−10 за предыдущий месяц воздержания), провал даёт 1 Порчи; apps/vampiric-dependency.mjs::useVampiricTest, кнопка «Утолить»"
  },
  "mutation.warpEater": {
    label: "Реализовано (wdbc-1rno): кнопка kind:\"script\" на этом же предмете («насытился») считает до 4 насыщений за календарный месяц (incrementThrottleCount, unit:\"month\") — конкретный эмоциональный триггер по субмутации (d10, зафиксирован при получении) движку не проверить, честное самоподтверждение игрока. module/rules/warp-eater.mjs::processWarpEaterMonthCheck на updateWorldTime (hooks.mjs) сам считает конец каждого календарного месяца: насыщений ≥4 — Порчи нет, иначе форсированный тест Cor+10 (провал = +1 Порчи)",
    source: "Мутация: Warp Eater (Общие мутации)",
    reader: "packs-src/mutations/Общие_мутации/Warp_Eater___Пожиратель_Варпа_CNYjlSI5fXnnaqYI.json (entry warpEater-feed) + module/rules/warp-eater.mjs, hooks.mjs (updateWorldTime)"
  },
  "mutation.warpTouched": {
    label: "10 субмутаций дают психологические W-тесты/эффекты — база не даёт эффекта без субмутации. Работают отдельными записями: 1 Страх Ярости (mutation.warpTouched.rageFear), 8 Вспыльчивость (mutation.warpTouched.quickToAnger), 10 Недоверие к Лечению (mutation.warpTouched.healMistrust), 7 Одиночество — запись «Модификатор теста» −10 на тесты W галочкой (одиночества система не видит, решение Сергея 04.12.2026). 2-3, 4-5, 6, 9 (ложь, правда, кража, брезгливость) — события за столом, по решению владельца 02.10.2026 остаются текстом на усмотрение ГМа",
    source: "Мутация: Warp-Touched (Общие мутации)",
    reader: "ЧЕРЕЗ ЗАПИСИ (справка Аудита 04.12.2026): механика — отдельными записями Конструктора на том же предмете, см. label. "
  },
  "mutation.wrappedInChaos": {
    label: "10 субмутаций (d10). Группа A реализована кодом: «4-5» Дымовая Завеса — kind:\"script\" wrappedInChaos-activate, шаблон Smoke(5) (тот же примитив, что уже даёт Fruit of Flesh/Плод Плоти); Cor 30+ «видит сквозь» — честно не автоматизировано (в системе нет движка видимости вообще). «7» Мухи — НЕ кнопка на этом предмете (эффект бьёт АТАКУЮЩЕГО, не владельца): реализована прямым чтением цели в module/sheets/attack-dialog.mjs (тот же приём, что уже даёт «Цель Повалена»/«Цель Оглушена» — статический badge + строка в thresholdParts), базовый штраф −5 растёт по тиру Ран цели (healthy/light/heavy/dying) до −20, эскалация при Избирательной атаке (до −40) читает живой чекбокс f.aimPenalty. «Полагающиеся на зрение» не сужается — применяется ко всем атакам. «10» Осквернённый Клинок — 1 непоглощ. урона себе → выбранному рукопашному оружию свойство Tainted; ДЛИТЕЛЬНОСТЬ ОКРУГЛЕНА: книга даёт «12 Раундов», реализовано как «до конца боя» (module/combat/wrapped-in-chaos.mjs::clearTaintedBladeBuffs на deleteCombat, тот же приём, что Blood Flame/Кровавое Пламя) — точного счётчика Раундов для временных weaponProp-грантов в системе нет ни у одной находки. «Клинковое» не сужается — система не классифицирует оружие по форме клинка, выбор любого рукопашного оружия свободный. «9» Рассечение Реальности — реализована кодом ПОСЛЕ переоценки (изначально числилась в Группе B «несёт готовый примитив system.incomingDamageReduction», при реализации выяснилось — поле заполняется ТОЛЬКО наркотиками, rules/character.mjs, жёстко зашито под drug.specialEffects.reduceDamageOnHit; по прямому решению пользователя примитив ОБОБЩЁН, не захардкожен под находку): module/rules/wrapped-in-chaos.mjs::realityRendingPenalty — чистая пересчётная функция (тот же паттерн межакторного правила, что psychic-sustain-target.mjs — без импортов, сканирует game.actors живьём в момент вычисления, ничего не хранит на цели), читается ЖИВЬЁМ в момент урона (combat/damage.mjs, рядом с Решимостью сражаться/Лишь Свет, отдельная строка в карточке; wdbc-bjy1.3 — раньше запекалась в system.incomingDamageReduction при пересчёте актора и не следила за движением токенов); действует на всех носителей токена владельца в радиусе 3м — книга даёт «+3 ко всему входящему урону», реализовано как −3 в incomingDamageReduction (это поле ВЫЧИТАЕТСЯ из урона в combat/damage.mjs, отрицательное значение = урон выше на ту же величину), суммируется от нескольких владельцев; «стабилизировать часть пространства, исключив до W.b союзников» — кнопка-диалог на предмете (module/apps/wrapped-in-chaos.mjs::useStabilizeRealityRending/promptExcluded, список UUID акторов во flags.warhammer-dbc.realityRendingExcluded, обрезан по текущему W.b владельца). НАЙДЕН И ИСПРАВЛЕН импорт-цикл: rules/wrapped-in-chaos.mjs НЕ импортирует tokenDocDistance из regions/auras.mjs (тот тащит apps/mechanics.mjs → regions/difficult-terrain.mjs, где DifficultTerrainBehaviorType расширяет foundry.data.regionBehaviors.RegionBehaviorType на верхнем уровне модуля — ReferenceError при импорте без Foundry-стаба) — формула продублирована локально, чтобы rules/character.mjs остался безопасен для тестов на «голых» объектах без стаба. «1» Тень — ПЕРВЫЙ примитив телепортации токена в проекте (по прямому запросу пользователя, не оставлено текстом): интерактивное размещение точки через canvas.regions.placeRegion (тот же клик-механизм, что уже даёт placeSmokeZone) — временный маркер-регион, координаты снимаются, регион тут же удаляется; проверка «в темноте» (свойство ландшафта \"dark\"), дистанция ≤10м от текущей позиции (tokenCenter/pxPerMeter), «раз в Раунд» — свой троттлинг (rules/cooldown.mjs, isCapabilityAvailable/markCapabilityUsed unit:\"round\"), независимый от общего Constructor-throttle этого диспетчера (тот один на все 10 субмутаций). «6» Сладкий Туман — газ радиусом 3м, СНИМОК в момент активации (не длящаяся зона — тот же снимок-приём, что у Мух/Жара Гнева по духу этого тикета); НОВОЕ Состояние sweetMist (module/constants/conditions.mjs, по прямому указанию пользователя): «−10 W (до −20 vs Charm), 3 часа после вдыхания» — момент истечения хранится доп. полем sweetMistExpiresAt (worldTime, тот же приём ручной надстройки сверх счётчика, что уже есть у burningSourceDamage/burningGraceRounds — в реестре Состояний нет 4-го типа counter под «часы»), снимается module/apps/wrapped-in-chaos.mjs::sweepSweetMistExpiry — зовётся из ТОГО ЖЕ Hooks.on(\"updateWorldTime\",…) в warhammer-dbc.mjs, что уже двигает виджет Календаря (по прямому указанию пользователя — «привязать к виджету Календаря»), не отдельным новым хуком. Респиратор/Противогаз — НОВЫЙ предикат module/rules/predicates.mjs::wearsGasProtection (Головной слот, gearCategory:\"head\", по имени — оба предмета не несут отдельного признака иммунитета к газу в системных полях, только текст/testMod). Сам штраф −10/−20 на тесты W — ОПИСАТЕЛЬНЫЙ (как у большинства Состояний книги, poisoned/dazed и т.п.): в системе нет центральной точки резолва тестов W, куда его можно подключить одной правкой (в отличие от Атаки — там уже есть attack-dialog.mjs). ПЕРЕОЦЕНКА «2-3» Фантомные Копии: изначально числилась архитектурно блокированной («нет направленного модификатора атакующий↔защитник для Защиты — только для Атаки, как у Мух»), но при разборе выяснилось — module/combat/defense.mjs уже резолвит attackerUuid в attackerActor ДО построения профиля теста (тот же путь, что уже даёт Разница Размеров Парированию, hand-of-khorne.mjs) — перенесена в реализованные: штраф −10 Уклонению защитника от рукопашной атаки владельца (module/combat/defense.mjs::_performDodge, modParts «Фантомные Копии атакующего»), бонус +20 на тесты Финта владельцу (module/combat/techniques.mjs::_showContestDialog, гейт по имени техники techDef.label===\"Финт\", тот же приём, что уже даёт Танец Обмана). Бонус к тестам Вольтов — честный блок: «Вольт» в системе НЕ отдельный бросок с порогом (module/combat/recoil.mjs — флаг disengageActive, навешивается ПОСЛЕ уже состоявшегося успешного Уклонения), нет к чему прибавлять число. «8» Жар Гнева (половина: штраф атакам против него/союзников) — реализована тем же приёмом, что Мухи (module/sheets/attack-dialog.mjs, wrathHeatMod, только рукопашные атаки), радиус 3м до союзника-держателя — тот же скан game.actors/tokenDocDistance, что у Рассечения Реальности; гейт книги «в Ярости ИЛИ связан рукопашной» сведён к «действует всегда при самой рукопашной атаке» (решение пользователя — «связан рукопашной» тавтологично верно в момент самой атаки). Плавка краски/испарение жидкостей в радиусе 1м от «8» — косметика, не автоматизирована. Находка «2-3»/«8» закрыта полностью — субмутации 1–10 Wrapped in Chaos все разобраны, ничего в очереди не осталось.",
    source: "Мутация: Wrapped in Chaos (Общие мутации)",
    reader: "module/apps/wrapped-in-chaos.mjs::activateWrappedInChaos (Дымовая Завеса, Осквернённый Клинок, Тень, Сладкий Туман)/sweepSweetMistExpiry/useStabilizeRealityRending, module/combat/wrapped-in-chaos.mjs::clearTaintedBladeBuffs, module/sheets/attack-dialog.mjs (targetFlies/fliesMod/fliesAimedMod — Мухи; wrathHeatMod — Жар Гнева), module/combat/defense.mjs::_performDodge (phantomCopiesDodgePenalty — Фантомные Копии), module/combat/techniques.mjs::_showContestDialog (phantomCopiesFeintBonus — Финт), module/rules/wrapped-in-chaos.mjs::realityRendingPenalty/hasPhantomCopies/phantomCopiesDodgePenalty/phantomCopiesFeintBonus/wrathHeatAttackPenalty + арифметика прочих, module/combat/damage.mjs (Рассечение Реальности — живьём в момент урона), module/rules/predicates.mjs::wearsGasProtection"
  },

  // ── Рунические Вязи (корбук стр. 433-434) — уникальный мистический эффект
  // на каждую вязь, вне полей Конструктора, заглушка данными, reader пуст ──
  "runicWeave.handOfTheRingbearer": {
    label: "+5 на ритуалы с кругами (тип ритуала «Ритуальный круг»): строка в Пороге ритуала. ЧАСТИЧНО: «замыкает Ритуальные Круги полудействием» — отдельного действия замыкания Круга в системе нет, это текст",
    source: "Руническая Вязь «Длань Кольценосца» (Core, стр. 433)",
    reader: "module/rules/runic-weave.mjs::ringWeaveBonus ← module/apps/ritual-cast.mjs::ritualThreshold: строка Порога «Руническая Вязь» у ритуалов типа «Ритуальный круг»; две вязи не складываются (Sahara runic-weaves-29)"
  },
  "runicWeave.goldenWall": {
    label: "Мешает Бестелесным, использующим Варп, проходить сквозь позолоченную поверхность — Трейт «Бестелесный» нигде не читается кодом (заглушка), не автоматизировано",
    source: "Руническая Вязь «Золотая Стена» (Core, стр. 433)",
    reader: ""
  },
  "runicWeave.ashesOfThePhoenix": {
    label: "Чудесное Спасение тратит только 1d5 Бесчестия/Порчи вместо обычного",
    source: "Руническая Вязь «Прах Феникса» (Core, стр. 433)",
    reader: "module/sheets/tabs/death.mjs — doMiraculousSave/showDeathSaveDialog, corDie сужен до 1d5"
  },
  "runicWeave.owlFeather": {
    label: "Несёт личную руну псайкера (flags.warhammer-dbc.runeOwnerUuid на вязи): +15 к психотесту силы, чья единственная цель — носитель; +30 Пси-чутью при определении сил на носителе — галочкой в окне теста Пси-чутья у владельца руны",
    source: "Руническая Вязь «Совиное Перо» (Core, стр. 433)",
    reader: "module/rules/runic-weave.mjs::owlFeatherBonus ← module/sheets/tabs/psychic.mjs::executePsychotest и окно манифестации (core-9); owlFeatherSenseRules ← rules/sources.mjs (источник owlFeatherSense, 9-core)"
  },
  "runicWeave.shieldOfRevulsion": {
    label: "−5 к штрафу W от демонического присутствия (ауры Daemonic Presence); складывается с Инфернальным Знакомством и другими щитами",
    source: "Руническая Вязь «Щит Отвращения» (Core, стр. 433)",
    reader: "module/rules/defiance-talents.mjs::dreadReductionTotal (RUNIC_DREAD_SHIELDS) ← module/regions/auras.mjs::dreadReductionFor: штраф Daemonic Dread от ауры для носителя установленной вязи смягчается, при нуле не выдаётся (Sahara runic-weaves-29)"
  },
  "psy.fulcrum": {
    label: "Точка Опоры: пока не Оглушён и не в Ступоре — тяжёлое оружие всегда Закреплено, сбить с ног нельзя",
    source: "Психосила «Точка Опоры» (Core, стр. 315)",
    reader: "module/rules/telekinetic-blades.mjs::fulcrumActive ← module/combat/brace-weapon.mjs, module/combat/status-resist.mjs (597-r2)"
  },
  "maglev.autocephaly": {
    label: "Маглев Автокефалия: во встречных тестах против Борьбы, сдвига и сбивания с ног можно сопротивляться от I вместо S (вариант в окне сопротивления)",
    source: "Техночудо «Маглев Автокефалия» (Core, стр. 374)",
    reader: "module/rules/maglev.mjs::autocephalyResistOptions ← module/combat/opposed-contest.mjs (7-core)"
  },
  "runicWeave.twins": {
    label: "Оглушение на 1 Раунд не развеивает силы, манифестированные через Медитацию (срыв — только если Раундов больше одного)",
    source: "Руническая Вязь «Близнецы» (Core, стр. 433)",
    reader: "module/combat/psychic-sustain.mjs::stunDropTriggered ← module/hooks.mjs (updateActor, 9-core)"
  },
  "runicWeave.stillWater": {
    label: "Скрывает от Света Разума/Эмпата/Выслеживания Разума и подобного; раз/Ход прерывает на себе Чтение Разума/Посылание Мыслей — эти силы не имеют механики обнаружения/прерывания в коде, не автоматизировано",
    source: "Руническая Вязь «Водная Гладь» (Core, стр. 433)",
    reader: ""
  },
  "runicWeave.breakwater": {
    label: "Раз в Раунд на силу дисциплины Телекинез (кнопка Сопротивления у цели) — окно: развеять силу или отменить её эффекты только на себе; тест Сопротивления не нужен. ЧАСТИЧНО: силы других дисциплин, перемещающие против воли, кодом не различаются; поддержание развеянной силы псайкер снимает сам",
    source: "Руническая Вязь «Волнолом» (Core, стр. 433)",
    reader: "module/combat/runic-weaves.mjs::offerBreakwater (module/rules/runic-weave.mjs::breakwaterAvailable) ← module/hooks.mjs .psy-resist-request-btn — core-9"
  },
  "runicWeave.secondSkin": {
    label: "Броня функционально становится частью тела для психосил (Касание Плоти, Огненная Форма и т.п.) — нет различия «часть тела vs надетый предмет» в схеме психосил-касания, не автоматизировано",
    source: "Руническая Вязь «Вторая Кожа» (Core, стр. 433)",
    reader: ""
  },
  "runicWeave.goldenBlade": {
    label: "Оружие бьёт Бестелесных, использующих Варп, как примитивное того же типа без свойства Primitive — Трейт «Бестелесный» нигде не читается кодом (заглушка), не автоматизировано",
    source: "Руническая Вязь «Золотой Клинок» (Core, стр. 433)",
    reader: ""
  },
  "runicWeave.bloodScript": {
    label: "Вязь на помещении (Регион): манифестирующий внутри получает эPR силы непоглощаемого R Dmg в голову и Кровотечение — само, строкой в карточке психотеста",
    source: "Руническая Вязь «Письмена Крови» (Core, стр. 433)",
    reader: "module/combat/runic-weaves.mjs::applyBloodScript ← module/sheets/tabs/psychic.mjs::executePsychotest (ключ у стоящих в Регионе — module/regions/runic-weave-zone.mjs) — core-9"
  },
  "runicWeave.fleshOfFlesh": {
    label: "Оружие запоминает последнее раненое им живое существо с душой (не демон, не техника); Проклятие на эту цель (единственный отмеченный токен) получает строку Порога «Плоть от Плоти: фокус +60» вместо Симпатии «фокус…»",
    source: "Руническая Вязь «Плоть от Плоти» (Core, стр. 433)",
    reader: "module/combat/runic-weaves.mjs::markFleshOfFlesh ← module/combat/damage.mjs (непоглощённый урон оружием); module/rules/runic-weave.mjs::fleshOfFleshFocusWeapon ← module/apps/ritual-cast.mjs::ritualThreshold — core-9"
  },
  "runicWeave.brokenMirror": {
    label: "Скрытая вязь показывает Прорицанию только размытое пятно без слов/действий — Прорицание (Divination) не имеет кода-обнаружителя, не автоматизировано",
    source: "Руническая Вязь «Разбитое Зеркало» (Core, стр. 433)",
    reader: ""
  },
  "runicWeave.bannerOfTheLeader": {
    label: "+10 Демоническому Владычеству над низшими демонами и демоническими зверями (все ранги ниже Герольда). «Если видят вязь» — по умолчанию видят, Мастер снимает бонус руками",
    source: "Руническая Вязь «Стяг Предводителя» (Core, стр. 433)",
    reader: "module/rules/runic-weave.mjs::bannerDominionBonus ← module/apps/demonic-dominion.mjs::rollDemonicDominion: Порог ритуалиста +10 против этого демона (core-9)"
  },
  "runicWeave.shieldOfSerenity": {
    label: "−10 к штрафу W от демонического присутствия (ауры Daemonic Presence); складывается с Инфернальным Знакомством и другими щитами",
    source: "Руническая Вязь «Щит Безмятежности» (Core, стр. 433)",
    reader: "module/rules/defiance-talents.mjs::dreadReductionTotal (RUNIC_DREAD_SHIELDS) ← module/regions/auras.mjs::dreadReductionFor: штраф Daemonic Dread от ауры для носителя установленной вязи смягчается, при нуле не выдаётся (Sahara runic-weaves-29)"
  },
  "runicWeave.whiteNoise": {
    label: "Излучает хаотичный Варп — пси-чутьё видит факт манифестации, но не природу сил и не поддерживаемые — нет уровней детализации у Пси-чутья в коде, не автоматизировано",
    source: "Руническая Вязь «Белый Шум» (Core, стр. 434)",
    reader: ""
  },
  "runicWeave.handOfTheLordOfRings": {
    label: "+10 на ритуалы с кругами (тип ритуала «Ритуальный круг»): строка в Пороге ритуала. ЧАСТИЧНО: «замыкает Ритуальные Круги свободным действием» — отдельного действия замыкания Круга в системе нет, это текст",
    source: "Руническая Вязь «Длань Владыки Колец» (Core, стр. 434)",
    reader: "module/rules/runic-weave.mjs::ringWeaveBonus ← module/apps/ritual-cast.mjs::ritualThreshold: строка Порога «Руническая Вязь» у ритуалов типа «Ритуальный круг»; две вязи не складываются (Sahara runic-weaves-29)"
  },
  "runicWeave.sipOfReality": {
    label: "Провал теста против Hallucinogenic — тест W+0 сразу в той же карточке; при Успехе тест считается пройденным и галлюцинации не накладываются. «Шлем или капюшон» — подсказка при нанесении, кодом не проверяется",
    source: "Руническая Вязь «Глоток Реальности» (Core, стр. 434)",
    reader: "module/hooks.mjs::_applyWeaponPropEffect — SIP_OF_REALITY_KEY (module/rules/runic-weave.mjs), тест W+0 через rollConditionCharTest (core-9)"
  },
  "runicWeave.reaper": {
    label: "Выжигание Души на ×2 максимума Ран цели восстанавливает псайкеру W.b цели Ран (урон Характеристики вместо Ран — правкой листа); после 3 применений вязь выгорает и перестаёт быть активной. Вязь любого оружия псайкера — какое оружие выжигало, кнопка Выжигания Души не знает",
    source: "Руническая Вязь «Жнец» (Core, стр. 434)",
    reader: "module/hooks.mjs::_reaperWeave (из _executeSoulBurn), module/rules/runic-weave.mjs::reaperTriggers/weaveAfterUse, module/apps/effects.mjs::isItemActive (runeBurnedOut) — Sahara runic-weaves-29"
  },
  "runicWeave.scapegoat": {
    label: "Пара вязей: кнопка на вязи первого носителя связывает её с отмеченным (T) носителем второй. Урон психосил и варп-оружия по первому уходит второму, если его токен на той же сцене в 90 м и вторая вязь действует (карточка «Козёл Отпущения»)",
    source: "Руническая Вязь «Козел Отпущения» (Core, стр. 434)",
    reader: "module/combat/runic-weaves.mjs::linkScapegoatWeave (кнопка kind:\"script\" в паке) и scapegoatRedirect ← module/combat/damage.mjs::applyDamageToActor (в начале) — core-9"
  },
  "runicWeave.crownOfThorns": {
    label: "1d10 непоглощаемого X Dmg в голову псайкеру, проигравшему носителю встречный тест Сопротивления на W — само, в карточке сравнения. ЧАСТИЧНО: демонический дар и одержимость встречным тестом не моделируются — их урон Мастер наносит руками. «Шлем или капюшон» — подсказка при нанесении",
    source: "Руническая Вязь «Корона Шипов» (Core, стр. 434)",
    reader: "module/combat/runic-weaves.mjs::crownOfThornsRetaliation ← module/sheets/actor-sheet.mjs::_maybePostOpposedComparison (opposedRequest.psychic из hooks.mjs genericTest); запись в псайкера — gm-relay op crownOfThorns (core-9)"
  },
  "runicWeave.labyrinthOfCracks": {
    label: "Кнопка под Феноменом/Прорывом карточки манифестации: аннулировать его — 1d5+эPR непоглощаемого E в голову и случайный враждебный демон из Бестиария (Феномен — низший, 1 заряд; Прорыв — 1d5 зарядов, на 3-4 высший зверь, на 5 герольд); после 9 зарядов вязь выгорает",
    source: "Руническая Вязь «Лабиринт Трещин» (Core, стр. 434)",
    reader: "module/combat/runic-weaves.mjs::labyrinthButtonsHtml/handleLabyrinthClick (module/rules/runic-weave.mjs::labyrinthOutcome) ← module/sheets/tabs/psychic.mjs (Феномен), module/hooks.mjs (.wh-labyrinth-btn) — core-9"
  },
  "runicWeave.shieldOfInevitability": {
    label: "Полностью нивелирует штраф W от демонического присутствия (ауры Daemonic Presence): штраф не выдаётся",
    source: "Руническая Вязь «Щит Неизбежности» (Core, стр. 434)",
    reader: "module/rules/defiance-talents.mjs::dreadReductionTotal (RUNIC_DREAD_SHIELDS) ← module/regions/auras.mjs::dreadReductionFor: штраф Daemonic Dread от ауры для носителя установленной вязи смягчается, при нуле не выдаётся (Sahara runic-weaves-29)"
  },
  "runicWeave.aegisOfGnelle": {
    label: "½AP брони (окр.▼) действует против Варп-оружия. На технику (по вязи на сторону) — не автоматизировано: урон технике идёт через combat/vehicle.mjs, не через эту точку",
    source: "Руническая Вязь «Эгида Г’Нелле» (Core, стр. 434)",
    reader: "module/combat/damage.mjs — ветка warpSoak в applyDamageToActor, armorAP = ⌊absorption/2⌋"
  },
  "runicWeave.steelGrimoire": {
    label: "Снимает штраф −1 эPR за поддержание одной психосилы (какая именно «вписана» — схема не различает, прощается 1 очко суммарной стоимости поддержания)",
    source: "Руническая Вязь «Стальной Гриммуар» (Core, стр. 434)",
    reader: "module/rules/character.mjs — prepareCharacterDerived(), sustainedCost −1 перед currentRating"
  },
  "runicWeave.cobaltFlame": {
    label: "Оружие с вязью нанесло непоглощённый урон цели с болезнями (предметы типа «Болезнь»): тест T−2×урон; за каждый нечётный Провал удаляется одна случайная болезнь, у Нургла — ещё 3 непоглощаемого E за каждую; Успех — иммунитет к вязи на 7 дней",
    source: "Руническая Вязь «Кобальтовое Пламя» (Core, стр. 434)",
    reader: "module/combat/runic-weaves.mjs::cobaltFlameOnDamage (module/rules/runic-weave.mjs::cobaltThreshold/cobaltCures) ← module/combat/damage.mjs (непоглощённый урон оружием) — core-9"
  },
  "runicWeave.brand": {
    label: "Рана от оружия считается личной руной для Пути Силы Нечестивые Символы — требование «своя руна» у Нечестивых Символов не проверяется кодом (текстовое поле), не автоматизировано",
    source: "Руническая Вязь «Клеймо» (Core, стр. 434)",
    reader: ""
  },
  "runicWeave.fireOfPower": {
    label: "Оружие с вязью — кандидат в Психофокус (выбор привязки на вкладке МИСТИКА), даёт его бонус к психотесту. ЧАСТИЧНО: «не занимает руку» — у системы нет проверки свободной руки для психосил, нечего снимать; «развеиваются, если оружие выпустить» — Мастер снимает поддержание руками",
    source: "Руническая Вязь «Огонь Власти» (Core, стр. 434)",
    reader: "module/rules/psy-focus.mjs::hasFireOfPowerWeave ← isPsyFocusItem/psyFocusCandidates — core-9"
  },
  "runicWeave.churningStream": {
    label: "Манифестация психосилы в 4 м от носителя (и самим носителем) вызывает Феномен автоматически; если он и так случился бы — +30 к его броску. ЧАСТИЧНО: Выжигание Души рядом с носителем — Феномен Мастер бросает руками",
    source: "Руническая Вязь «Бурлящий Поток» (Core, стр. 434)",
    reader: "module/combat/runic-weaves.mjs::churningStreamNear, module/rules/runic-weave.mjs::churningStreamPhenomena ← module/sheets/tabs/psychic.mjs::executePsychotest — core-9"
  },
  "runicWeave.mirrorOfRsuleira": {
    label: "Раз в 9 дней (по игровому времени): психосила подействовала после встречного теста Сопротивления — окно: Реакцией аннулировать её (и на других целях), за Очко Бесчестия ещё и обратить против псайкера. ЧАСТИЧНО: эффект силы на псайкера и снятие с прочих целей Мастер применяет по карточке; силы без встречного теста Зеркало не ловит",
    source: "Руническая Вязь «Зеркало Р’Сулейра» (Core, стр. 434)",
    reader: "module/combat/runic-weaves.mjs::offerMirror (module/rules/runic-weave.mjs::mirrorReady) ← module/sheets/actor-sheet.mjs::_maybePostOpposedComparison — core-9"
  },
  "runicWeave.trapOfHazofet": {
    label: "Кнопка на вязи (жмёт Мастер, отметив демона): демон после успешной Одержимости тестирует W−30; Успех — Одержимость проиграна, Провал — демон вселяется в выбранное оружие носителя (Демоническое оружие, Связывание +1 за каждый нечётный Провал после 1-го, свойства — тем же кодом, что Кузница Душ). Вязь выгорает в любом случае. Саму Одержимость кодом не моделирует",
    source: "Руническая Вязь «Ловушка Хазофета» (Core, стр. 434)",
    reader: "module/combat/runic-weaves.mjs::springHazofetTrap (кнопка kind:\"script\" в паке; module/rules/runic-weave.mjs::hazofetBinding) → module/apps/demon-weapon-forge.mjs::bindDemonIntoWeapon — core-9"
  },
  "runicWeave.runicArmourOfFenris": {
    label: "Не перегружающийся чародейский щит-дефлектор 1-65 против урона психосил (кроме непрямых), Варп-оружия и Выжигания Души. Участвует в выборе «сильнейший щит»: если надет щит-предмет сильнее 65, катится он. Освящённое оружие и обход демонических щитов Фенриса пропускают",
    source: "Руническая Вязь «Рунная Броня Фенриса» (Core, стр. 434)",
    reader: "module/combat/damage.mjs::_rollActiveShield (opts.fenris, module/rules/runic-weave.mjs::fenrisApplies) → module/combat/runic-weaves.mjs::rollFenrisWard; module/hooks.mjs::_executeSoulBurn — core-9"
  },

  // ── Выдаются ПРАВИЛОМ из кода, а не записью Конструктора (wdbc-m7we) ─────
  // Шесть возможностей, которые работали и читались, но в реестре не значились:
  // библиотека правил (module/rules/library/) кладёт их эффектом grantFlag
  // напрямую, минуя проверку isKnownCapability. Побочный вред был не
  // косметический — имени не было в списке Конструктора, и автор контента не
  // мог выдать то же самое ДАННЫМИ. А ровно это механизм и обещает: см.
  // комментарий в rules/flags.mjs про Арлекина, который «лечится как
  // космодесантник» и должен получать healing.astartes из своих данных.
  // Сторож против повторения — test/rules/capability-registry-complete.test.mjs.
  "healing.astartes": {
    label: "Физиология Астартес: при лечении всегда считается отдыхающим",
    source: "Раса Астартес, «Физиология Астартес» (module/rules/library/astartes.mjs)",
    reader: "module/sheets/tabs/healing.mjs — расчёт скорости лечения (isAstartes) и подсказка в панели"
  },
  "weapons.legion": {
    label: "Сложение под легионное оружие: своё берёт без штрафа, чужое — со штрафом за тесную спусковую скобу",
    source: "Раса Астартес, «Физиология Астартес» (module/rules/library/astartes.mjs)",
    reader: "module/rules/legion-fit.mjs — LEGION_FIT_FLAG"
  },
  "weapons.ogryn": {
    label: "Сложение под огринское оружие: своё берёт без штрафа, чужое — со штрафом (−10, стрелковое −20; кроме гранат и своих кулаков); рукопашное чужое ломается на 1-3 на 1d10",
    source: "Раса Огрин (module/rules/library/ogryn.mjs) и запись Конструктора на Черте «Brute Physiology / Физиология Громилы» (Миньон с Чертой «Огрин»)",
    reader: "module/rules/ogryn-fit.mjs::ogrynAttackPenalty (OGRYN_FIT_FLAG), подключено в module/sheets/attack-dialog.mjs; поломка — module/combat/ogryn-weapon-break.mjs::ogrynBreakApplies"
  },
  // ── Физиология Громилы (Огрин, корбук, глава I) ─────────────────────────
  "brutePhysiology.passiveRegen": {
    label: "Пассивно восстанавливает Раны: 1 в минуту легко раненым, 1 в 10 минут тяжело, 1 в час критически (Hardy не влияет) — по Календарю и по Раундам боя (5 с), поверх обычного лечения",
    source: "Brute Physiology / Физиология Громилы",
    reader: "module/combat/ogryn-regen.mjs::ogrynRegenAdvance — часы Состояний (module/combat/condition-clock.mjs, ogrynRegenClock) и смена Раунда (module/hooks.mjs, ogrynRegenCombatRound); арифметика module/rules/ogryn-regen.mjs::ogrynRegenStep"
  },
  "brutePhysiology.bleedingNoDeath": {
    label: "Не может умереть от Кровотечения (иммунитет к Обескровливанию — отдельной записью «Состояние: иммунитет» на той же Черте)",
    source: "Brute Physiology / Физиология Громилы",
    reader: "module/combat/condition-ticks.mjs::processConditionTurnEnd (исход «смерть» броска Кровотечения не убивает)"
  },
  "brutePhysiology.shakeOffStun": {
    label: "В конце своего Хода автоматически снимает Оглушение",
    source: "Brute Physiology / Физиология Громилы",
    reader: "module/combat/condition-ticks.mjs::processConditionTurnEnd"
  },
  "fate.save": {
    label: "Пламенная вера: при трате Очка Судьбы бросок 1d10, на 1 очко не тратится",
    source: "Происхождение «Мир-храм» (module/rules/library/homeworlds.mjs)",
    reader: "module/rules/fate-save.mjs — FATE_SAVE_FLAG"
  },
  "attack.surpriseImmune": {
    label: "Паранойя Выжившего: по нему не работает бонус атаки «Цель Врасплох»",
    source: "Происхождение «Мир смерти» (module/rules/library/homeworlds.mjs)",
    reader: "module/sheets/attack-dialog.mjs — галочка «Цель Врасплох» (immuneFlag)"
  },
  "assist.beyondCap": {
    label: "Ну-ка вместе: помогает сверх обычного лимита помощников",
    source: "Происхождение «Промышленный мир» (module/rules/library/homeworlds.mjs)",
    reader: "module/rules/assists.mjs — ASSIST_BEYOND_CAP_FLAG"
  },
  "fear.faithInThePast": {
    label: "Абсолютная вера в прошлое: Очко Судьбы за провал теста Страха",
    source: "Происхождение «Мир-кладбище» (module/rules/library/homeworlds.mjs)",
    reader: "module/combat/fear.mjs — FAITH_FLAG"
  },

  // ── Черты Наги (сверка главы I, rules/naga-traits.mjs) ──────────────────
  // Имена — по правилу, не по расе: «иммунитет к ядам», «+1 Рана в сутки» и
  // «затянуть Кровотечение» дословно повторяет Физиология Сслита.
  "movement.walkHalved": {
    label: "SPD пешком вдвое меньше (округление вверх): Полушаг, Полное, Натиск и Бег считаются от уменьшенного SPD",
    source: "Trait: Amorphous / Аморфный",
    reader: "module/rules/character/movement.mjs (после Четвероногого, до Стойки/Поваленного; строка «Аморфный» в разборе SPD). Полёт не затрагивается"
  },
  "defence.enemyEvasionPenalty": {
    label: "Враги получают −10 на Избегания (Уклонение и Парирование) против атак носителя",
    source: "Trait: Alluring Presence / Чарующее Присутствие (Слаанеш)",
    reader: "module/rules/alluring-presence.mjs alluringPresencePenalty() — module/combat/defense.mjs (_performDodge и Парирование, по attackerUuid)"
  },
  "damage.bloodForTheBloodGod": {
    label: "+2 к рукопашному урону за каждое убийство (цель выведена из строя), до +8, до конца боя",
    source: "Trait: Blood for the Blood God / Кровь Богу Крови (демоны Кхорна)",
    reader: "module/combat/demon-god-traits.mjs bloodGodOnKill (module/combat/damage.mjs) + bloodGodBonusOf (module/combat/attack.mjs), сброс — module/hooks.mjs deleteCombat; правило — module/rules/demon-god-traits.mjs"
  },
  "wounds.mockeryOfLife": {
    label: "Раз в Раунд, когда урон опускает Раны ниже 0 — тест Т+10, успех: остаться с 0 Ран; Sanctified обходит",
    source: "Trait: Mockery of Life / Насмешка Над Жизнью (демоны Нургла)",
    reader: "module/combat/demon-god-traits.mjs mockeryOfLifeOnDamage — module/combat/damage.mjs (перед applyWoundLoss); правило — module/rules/demon-god-traits.mjs"
  },
  "wounds.warpInstability": {
    label: "Если с конца своего Хода получал урон и до конца текущего сам не наносил — в конце Хода тест W+0, провал: 1d5+Провалы Energy-урона без поглощения; Раны ниже 0 — изгнание в Варп",
    source: "Trait: Warp Instability / Варп-Нестабильность",
    reader: "module/combat/warp-instability.mjs — отметки (module/combat/damage.mjs), конец Хода (module/hooks.mjs), изгнание banishToWarp; правило — module/rules/warp-instability.mjs"
  },
  "plane.incorporeal": {
    label: "Бестелесный план: +30 Скрытность; атаковать и быть атакованным можно только на одном плане",
    source: "Trait: Incorporeal / Бесплотный",
    reader: "module/rules/incorporeal.mjs isIncorporealNow — module/rules/library/core.mjs (plane.incorporealStealth), module/sheets/attack/dialog.mjs (planeAttackBlockReason)"
  },
  "plane.phase": {
    label: "Может за полудействие входить в бестелесное состояние и выходить из него",
    source: "Trait: Phase / Фаза",
    reader: "module/apps/phase-shift.mjs togglePhase (кнопка записи kind:script на Черте) → флаг planeToggled, читает module/rules/incorporeal.mjs"
  },
  "damage.swarmHalf": {
    label: "Обычные атаки (без Blast/Flame/Spray/Scatter) наносят половину урона (окр. вверх) до Поглощения",
    source: "Trait: Swarm / Рой",
    reader: "module/rules/swarm.mjs swarmDamage — module/combat/damage.mjs applyDamageToActor (до Поглощения); свойство Scatter едет в кнопке урона (data-scatter, attack-card.mjs → hooks.mjs)"
  },
  "resist.sturdy": {
    label: "+20 к сопротивлению Борьбе и Оглушению; +30 к сопротивлению сбиванию с ног и отбрасыванию",
    source: "Trait: Sturdy / Надёжный",
    reader: "module/rules/sturdy.mjs sturdyResistMods — module/combat/grapple.mjs, module/combat/knockdown.mjs, module/sheets/tabs/combat.mjs"
  },
  "pain.absorb": {
    label: "Впитывать боль окружающих: Реакция, цель в P.b м, +1 Очко Боли, раз в Раунд с цели",
    source: "Trait: Through the Pain / Через Боль",
    reader: "module/apps/absorb-pain.mjs absorbPain (кнопка записи kind:script на Черте); правило — module/rules/absorb-pain.mjs"
  },
  "possession.immune": {
    label: "Не может быть одержим: Атака Одержимостью по носителю не начинается",
    source: "Trait: Untouchable / Неприкосновенные; Heart of Stone / Каменное Сердце",
    reader: "module/apps/possession-attack.mjs attemptPossessionAttack"
  },
  "shield.ignoreDaemon": {
    label: "Игнорирует силовые (чародейские) щиты демонов, по которым бьёт",
    source: "Trait: Untouchable / Неприкосновенные",
    reader: "module/combat/damage.mjs _attackerIgnoresDaemonShield → _rollActiveShield (skipWarp)"
  },
  "weapon.autoBraced": {
    label: "Тяжёлое оружие всегда Закреплено (гироскопическая стабилизация)",
    source: "Trait: Auto-Stabilized / Авто-Стабилизированный",
    reader: "module/combat/brace-weapon.mjs isBraced — module/sheets/attack/mods.mjs, module/sheets/sheet-helpers.mjs, module/combat/attack.mjs"
  },
  "psychic.perilTwoRolls": {
    label: "Два броска на Прорывы Варпа, берётся более мягкий результат",
    source: "Trait: Soul-Bound / Душесвязанный",
    reader: "module/combat/rubric-sorcerer.mjs rollPeril (общий бросок Прорыва: sheets/tabs/psychic.mjs, combat/calm-warp.mjs)"
  },
  "damage.morituri": {
    label: "Непоглощённый урон в часть тела с носимой бронёй AP ≤ 2 делится на 3 (окр. вверх)",
    source: "Trait: Morituri / Идущие на Смерть (Гладиатор)",
    reader: "module/rules/morituri.mjs morituriDamage — module/combat/damage.mjs applyDamageToActor (после поглощения)"
  },
  "pool.momentum": {
    label: "Очки Момента Гладиатора: +1 за удачный удар/Избегание, −1 за промах/попадание, до A.b, +5 к WS/S/A за очко, сброс в конце боя",
    source: "Trait: Momentum / Момент (Гладиатор)",
    reader: "module/combat/momentum.mjs (addMomentum, momentumOnDamage/OnAttackMiss/OnEvade, clearMomentum, spendMomentum) — module/combat/damage.mjs, attack.mjs, defense.mjs, module/hooks.mjs; правило module/rules/momentum.mjs, +5 за очко — module/rules/library/core.mjs gladiator.momentum"
  },
  "damage.structuralAnalysis": {
    label: "Одиночная Избирательная атака: +I.b к Dmg",
    source: "Trait: Structural Analysis / Структурный Анализ (Секутор)",
    reader: "module/combat/attack.mjs (structuralBonus), правило module/rules/mechanicus-monk-traits.mjs structuralAnalysisBonus"
  },
  "weapon.noEnergy": {
    label: "Не может использовать оружие, наносящее E Dmg",
    source: "Trait: Forsake the Flame / Отвергни Пламя (Чумной Монах)",
    reader: "module/sheets/attack/dialog.mjs (отказ атаки), правило module/rules/mechanicus-monk-traits.mjs isEnergyWeapon"
  },
  "weapon.reliableSoldier": {
    label: "Выбранный тип рукопашного и стрелкового оружия: +2 Dmg, +1 Pen",
    source: "Trait: Reliable Soldier / Надёжный Вояка",
    reader: "module/apps/reliable-soldier.mjs (выбор типов), module/combat/attack.mjs (reliable), module/rules/reliable-soldier.mjs"
  },
  "fate.bloodOfHeroes": {
    label: "Раз за битву: W+10 — Unnatural (+1) на выбранную Характеристику до конца битвы; смена W−10",
    source: "Trait: The Blood of Heroes / Кровь Героев",
    reader: "module/combat/fate-abilities.mjs useBloodOfHeroes, clearBloodOfHeroes (module/hooks.mjs); правило module/rules/fate-abilities.mjs"
  },
  "fate.performance": {
    label: "Раз в Раунд: Реакция + Очко Судьбы — +A.b к поглощению до начала следующего Хода",
    source: "Trait: Performance / Выступление",
    reader: "module/combat/fate-abilities.mjs usePerformance; правило module/rules/fate-abilities.mjs"
  },
  "size.amorphousShift": {
    label: "Раз в Ход менять свой Размер на 1 или 2 (вверх или вниз); SPD не меняется",
    source: "Trait: Amorphous / Аморфный",
    reader: "кнопка записи kind:\"script\" на Черте → module/apps/amorphous-size.mjs shiftAmorphousSize (флаг amorphousSizeShift) → module/rules/character/movement.mjs (sizeTotal, без SPD); раз за Раунд боя — флаг amorphousSizeRound"
  },
  "grapple.autoEscape": {
    label: "Вырваться и Выкрутиться из Борьбы удаются сами, без теста (тратят Полное действие)",
    source: "Trait: Amorphous / Аморфный",
    reader: "module/combat/grapple.mjs attemptAutoEscape() — кнопки «Вырваться»/«Выкрутиться» диалога Борьбы"
  },
  "suppression.immune": {
    label: "Иммунитет к Подавлению: тест Подавления проходится автоматически",
    source: "Trait: From Beyond / Не От Мира Сего",
    reader: "module/combat/suppression.mjs rollSuppressionTest (рядом с рукопашным контактом и «заведомо безопасно»)"
  },
  "panic.immune": {
    label: "Иммунитет к Панике: тест Паники (от Горения) проходится автоматически",
    source: "Trait: From Beyond / Не От Мира Сего",
    reader: "module/combat/condition-ticks.mjs (Паника от Горения, рядом с «Храбростью» и Пожарным)"
  },
  "psychic.mindImmune": {
    label: "Иммунитет к психосилам, влияющим на разум (Телепатия: Мезмеризм, Иллюзионизм): тест Сопротивления не открывается, если цель сама не пожелает",
    source: "Trait: From Beyond / Не От Мира Сего",
    reader: "module/rules/mind-immunity.mjs mindImmunityBlocksPower() — module/hooks.mjs (гейт «Тест Сопротивления», спрашивает «пустить силу?»)"
  },
  "soak.bodyTbPlusOne": {
    label: "+1 к T.b в расчёте поглощения урона торсом (не к значению T)",
    source: "Implant: Bionic Heart / Бионическое Сердце (Good.Q и Best.Q)",
    reader: "module/combat/damage.mjs::applyDamageToActor — tb += 1 при попадании в торс"
  },
  "poison.immune": {
    label: "Иммунитет к ядам: Toxic не травит (ни теста, ни Отравления, ни урона), яды-препараты не действуют",
    source: "Abominable Physiology / Изуверская Физиология (Нага)",
    reader: "module/hooks.mjs::_applyWeaponPropEffect (Toxic, через apps/naga-traits.mjs::poisonImmunitySource); module/sheets/tabs/drugs.mjs::applyDrug (препарат категории «яд»). Состояние Отравление любым другим путём гасит соседняя запись kind:\"condition\" immunity на той же Черте"
  },
  "immunity.stimulantsMedicine": {
    label: "Иммунитет к стимуляторам и лекарствам: препараты «Медицина» и «Наркотики» не действуют (доза тратится)",
    source: "Machine (X) / Машина (core, стр. 108)",
    reader: "module/rules/body-drug-immunity.mjs::bodyDrugImmunity — module/sheets/tabs/drugs.mjs::applyDrug"
  },
  "drugs.afterEffectAddictionImmune": {
    label: "Иммунитет к пост-эффектам и зависимости от наркотиков, даже сверхъестественных",
    source: "Abominable Physiology / Изуверская Физиология (Нага)",
    reader: "module/sheets/tabs/drugs.mjs::drugAftermathImmunity — rollAddictionTest (тест не нужен) и triggerAfterEffect (пост-эффект не наступает)"
  },
  "healing.extraWoundDaily": {
    label: "Дополнительно вылечивает себе 1 Рану в сутки (сверх обычного лечения)",
    source: "Abominable Physiology / Изуверская Физиология (Нага)",
    reader: "module/apps/naga-traits.mjs::extraWoundDailyClock — часы Календаря (combat/condition-clock.mjs), арифметика rules/naga-traits.mjs::extraWoundDailyPlan"
  },
  "bleeding.selfStanchTurnStart": {
    label: "В начале своего Хода затягивает Кровотечение тестом T+0 (катается сам)",
    source: "Abominable Physiology / Изуверская Физиология (Нага)",
    reader: "module/combat/condition-ticks.mjs::processConditionTurnStart"
  },
  "bite.venomD10": {
    label: "Укус использует кубик 1d10 вместо 1d5",
    source: "Adaptive Venom / Адаптивная Отрава (Нага)",
    reader: "module/combat/attack.mjs (атака Укусом) и module/combat/grapple.mjs::_doBite (Укус в Борьбе) — rules/naga-traits.mjs::venomBiteDamage"
  },
  "grapple.constrictorTail": {
    label: "Хвост для Захвата и Борьбы: пара рук (руки свободны), Unnatural S (6) для урона «Заломить», +20 на тесты Athletics в Захвате и Борьбе",
    source: "Constrictor / Удав (Нага)",
    reader: "module/combat/grapple.mjs — attackerHoldFields/isTailHold/constrictorAthleticsBonus/_resolveWrenchSuccess; module/rules/hands.mjs::grappleHandsUsed (хвост не занимает рук)"
  },
  "patronage.lockedSlaanesh": {
    label: "Покровительство Слаанеш с начала игры; потерять его нельзя",
    source: "Dark Prince's Child / Дитя Тёмного Принца (Нага)",
    reader: "module/apps/naga-traits.mjs — grantLockedPatron (createItem) и enforceLockedPatron (preUpdateActor), хуки в warhammer-dbc.mjs"
  },
  "infamy.darkPrinceMilestones": {
    label: "Впервые набирая 30/60/90 Inf — выбор: Многорукий +2 или +2 к максимуму Очков Бесчестия",
    source: "Dark Prince's Child / Дитя Тёмного Принца (Нага)",
    reader: "module/apps/naga-traits.mjs::checkDarkPrinceMilestones — хуки updateActor/createItem в warhammer-dbc.mjs; пороги rules/naga-traits.mjs::darkPrinceMilestonesDue"
  },
  "command.cannotReceive": {
    label: "Не получает преимуществ Командования — ни от командира, ни от координатора",
    source: "Vanity Unbound / Безграничное Тщеславие (Нага)",
    reader: "module/combat/command-state.mjs::commandNodesFor (refusesCommand — над актором нет узлов командования)"
  },


  // ── Метка на САМОМ предмете (wdbc-wdlw) ─────────────────────────
  // Полтора десятка мест спрашивают не актора, а КОНКРЕТНЫЙ предмет:
  // «эта ли Мутация — Освежёванный». Возможность актора сюда не годится: она
  // живёт на акторе и вернуть сам предмет не может, а половина этих мест
  // читает у найденного предмета его же поля.
  //
  // Ключ тот же и из этого же реестра — одно имя, два читателя:
  // itemHasKey(предмет, ключ) — «этот предмет и есть X» (rules/item-marker.mjs),
  // hasRuleFlag(актор, ключ) — «у актора есть X». Это не совпадение, а одно
  // утверждение с разных сторон.
  "talent.bloodShield": {
    label: "Талант «Кровавый Щит» — опознание самого предмета",
    source: "Blood Shield / Кровавый Щит (packs-src/talents/Элитные_архетипы)",
    reader: "module/rules/blood-shield.mjs isBloodShieldItem()"
  },
  "mutation.cancerousHealing": {
    label: "Мутация «Раковое Исцеление» — опознание самого предмета",
    source: "Cancerous Healing / Раковое Исцеление (packs-src/mutations/Дары_Богов)",
    reader: "module/rules/cancerous-healing.mjs isCancerousHealingItem()"
  },
  "power.daemonblood": {
    label: "Психосила «Кровь Демона» — опознание самого предмета",
    source: "Daemonblood / Кровь Демонов (packs-src/psychic-powers/РЕДКИЕ_ДИСЦИПЛИНЫ)",
    reader: "module/rules/daemonblood.mjs isDaemonbloodItem()"
  },
  "talent.eternalWar": {
    label: "Талант «Вечная Война» — опознание самого предмета",
    source: "The Eternal War / Вечная Война (packs-src/aeldari-talents/Элитные_архетипы)",
    reader: "module/rules/eternal-war.mjs isEternalWarItem()"
  },
  "talent.psychicSprint": {
    label: "Психический Рывок (Высший Варлок): кнопка на листе Таланта — тест W−30+3×эPR (эPR — текущий Пси-Рейтинг); успех даёт временный эффект +эPR к SPD на этот и следующий Раунд (до конца Хода носителя в следующем Раунде), на это время Полное Движение, Бег и Натиск стоят на 1 ОД меньше (списывается само), раз за бой, попытка засчитывается и при провале. Вне боя бросок разрешён: результат ждёт на акторе (флаг psychicSprintPending, он же ячейка «раз за бой» до боя) и с началом боя становится эффектом 1-го Раунда. НЕ покрыто: Толчок и Феномены эPR не повышают; срок привязан к Ходу, шедшему в момент нажатия.",
    source: "A Psychic Sprint / Психический Рывок (packs-src/aeldari-talents/Элитные_архетипы/Высший_Варлок)",
    reader: "module/apps/talent-actions.mjs (кнопка) → module/combat/psychic-sprint.mjs::startPsychicSprint (тест; вне боя — ожидание, ::processPsychicSprintCombatStart по updateCombat в module/hooks.mjs; эффект SPD через module/combat/timed-effects.mjs::grantTimedEffect, отметка «раз за бой» rules/cooldown.mjs); module/rules/psychic-sprint.mjs; скидка ОД — combat/psychic-sprint.mjs::movementApCost в combat/movement-actions.mjs (declareFullMove, declareRun, declareCharge) и sheets/attack/dialog.mjs (Натиск как База атаки)"
  },
  "mutation.flayed": {
    label: "Мутация «Освежёванный» — опознание самого предмета",
    source: "Flayed / Освежеванный (packs-src/mutations/Общие_мутации)",
    reader: "module/rules/flayed.mjs isFlayedItem()"
  },
  "trait.parasite": {
    label: "Реализовано частично (wdbc-ux8a). «Паразит должен коснуться жертвы и сохранять контакт как минимум 1d5 Ходов +1 Ход за каждый уровень брони в точке контакта... Успешно завершив заражение, получает полный контроль над телом и разумом хоста — действует в его Инициативу, использует его I/P/W, лучший из WS/BS... не может использовать психосилы, Чудеса Веры, Warp-Gifted». Контакт/длительность/срыв — module/apps/parasite-trait.mjs::beginParasiticContact (кнопка на предмете-Трейте, цель — game.user.targets, 1d5 + ручная поправка на броню/Pen — нет автосканера брони именно точки контакта)/tearOffParasite (1d5 непоглощ. Rending в торс) — Состояние parasiticContact (module/constants/conditions.mjs), счётчик тикает генерик-циклом combat/condition-ticks.mjs, спец-хук на 0 зовёт completeInfection, который маршрутизирует: Опарыш-Паразит/Maggot Parasite (свой текст переопределяет финал на полное поглощение, module/apps/maggot-parasite.mjs) vs общий фьюжн (флаг possessedByParasiteUuid). Числовая часть фьюжна — module/rules/parasite-trait.mjs::fuseParasiteCharacteristic (цикл характеристик character.mjs — до Бонусов/Навыков/Здравомыслия, wdbc-bjy1.4) — Int/Per/WP паразита вместе с Бонусами, applyParasiteFusion (хвост) — Инициатива, WS/BS — max(хост, паразит); блок собственных психосил — module/sheets/tabs/psychic.mjs::showManifestDialog (тот же гейт-приём, что mimicWireBlocksPowers). НЕ автоматизировано (честная граница, отмечено и в notes самого предмета): перенос Навыков/Талантов хосту (нет канала временной выдачи чужих без физического клонирования предметов), блок Чудес Веры/Warp-Gifted (нет единой точки активации, как у психосил/техночудес), редирект неизбирательных атак в хост (требовал бы различимого отдельного токена паразита ВНУТРИ хоста — в текущей модели слияния его нет).",
    source: "Parasite / Паразит (Трейт — общий, packs-src/traits/Элитные_архетипы/Медуза, использует также Опарыш-Паразит/Maggot Parasite и архетип Медузы)",
    reader: "module/rules/parasite-trait.mjs (флаги/applyParasiteFusion), module/apps/parasite-trait.mjs (beginParasiticContact/tearOffParasite/completeInfection/leaveParasiticHost — кнопка «Покинуть хоста» на Черте), module/combat/condition-ticks.mjs (спец-хук на 0), module/rules/character.mjs (хвост prepareCharacterDerived), module/sheets/tabs/psychic.mjs (блок манифестации)"
  },
  "talent.kingsPlate": {
    label: "Талант «Пластина Короля» — опознание самого предмета",
    source: "King's Plate / Латы Короля (packs-src/talents/Элитные_архетипы)",
    reader: "module/rules/kings-plate.mjs isKingsPlateItem()"
  },
  "talent.volunteerActor": {
    label: "Реализован кодом (wdbc-ux8a, Аэльдари — Атхистаур/Мимик). «Если рукопашная атака по правилам Silent Elimination с модификацией «Поцелуй Мимика» ДОЛЖНА убить цель, персонаж может вместо этого оставить её с 1 раной и ввести мононить... лишается речи и движения... может управлять целью». Триггер «атака должна убить» НЕ автодетектируется (в системе нет сигнала «атака смертельна» — смерть текстовая, только combat/crit-effect-parser.mjs::textAssertsDeath даёт кнопку, а не автоматический факт), равно как Silent Elimination/«врасплох со спины» — нет детектора «атака из скрытности». Кнопка «Поцелуй Мимика» (module/combat/damage.mjs, заменяет «Констатировать смерть») появляется, когда МАШИНОЧИТАЕМО сошлись 3 условия: крит-эффект утверждает смерть (textAssertsDeath), атакующий несёт этот Талант, удар нанесён именно оружием «Поцелуй Арлекина» (module/rules/volunteer-actor.mjs::isHarlequinsKissItem, по имени) — Silent Elimination и «со спины» подтверждает стол самим кликом. Клик (module/apps/volunteer-actor.mjs::captureWithMimicWire): Раны цели → 1, накладывает НОВОЕ Состояние mimicWire (module/constants/conditions.mjs) — «лишается речи и движения» ОПИСАТЕЛЬНО (как у helpless, нет общего isHelpless()-гейта в системе), доп. поле mimicWireBlocksPowers — «за 10 сек/1м можно лишить психосил/техночудес» (машиночитаемо блокирует манифестацию через module/sheets/tabs/psychic.mjs, тот же приём, что highSorceryManifestBlocked у Perfect Sorcerer), устанавливает контроль через ОБЩИЙ НОВЫЙ примитив module/rules/actor-control.mjs (по прямому запросу пользователя — «контроль чужого токена» переиспользуем на будущие находки: Maggot Parasite/Опарыш-Паразит и т.п., НЕ используем на Exarch of the Eagle Pilots — там свой экипаж, не адверсариальный захват). Обрыв нити (кнопка «Оборвать нить») — смерть цели, реюз существующего deathButtonHtml/textAssertsDeath (не новый механизм смерти — в системе смерть всегда так). Хирургическое извлечение без вреда — 16ч worldTime-таймер (module/rules/volunteer-actor.mjs, тот же такт, что Cast Out of Death) + тест Medicae(I)−40 в конце — ПОДТВЕРЖДАЕТСЯ ВРУЧНУЮ кнопкой (система не гонит бросок Навыка сама, честная граница, как у остального тикета). Реальная передача Foundry-владения токеном (можно физически подвигать чужой токен) — необязательный довесок, relay через активного ГМ (Actor.ownership правит только GM, Foundry v13; тот же приём, что apps/demon-mount.mjs), best-effort — при отказе (нет активного ГМ) правило-флаг всё равно работает.",
    source: "Volunteer Actor / Доброволец Актёр (Аэльдари — Атхистаур/Мимик, packs-src/aeldari-talents/Элитные_архетипы)",
    reader: "module/rules/volunteer-actor.mjs (isHarlequinsKissItem/scheduleMimicWireSurgery/isMimicWireSurgeryReady), module/apps/volunteer-actor.mjs (captureWithMimicWire/cutMimicWire/startMimicWireSurgery/checkMimicWireSurgery/confirmMimicWireExtraction), module/combat/damage.mjs (кнопка вместо deathButtonHtml), module/rules/actor-control.mjs + module/apps/actor-control.mjs (общий примитив контроля)"
  },
  "mutation.plagueShepherd": {
    label: "Мутация «Пастырь Чумы» — опознание самого предмета",
    source: "Plague Shepherd / Чумной Пастырь (packs-src/mutations/Дары_Богов)",
    reader: "module/rules/plague-shepherd.mjs isPlagueShepherdItem()"
  },
  "techPower.psalmUnseenFortress": {
    label: "Техносила «Псалом Незримой Крепости» — опознание самого предмета",
    source: "Psalm of the Unseen Fortress / Псалом Незримой Крепости (packs-src/tech-powers/ТЕХНОЧУДЕСА)",
    reader: "module/rules/psalm-unseen-fortress.mjs isPsalmUnseenFortressItem()"
  },
  "mutation.tirelessWarrior": {
    label: "Мутация «Неутомимый Воин» — опознание самого предмета",
    source: "Tireless Warrior / Неутомимый Воин (packs-src/mutations/Дары_Богов)",
    reader: "module/rules/tireless-warrior.mjs isTirelessWarriorItem()"
  },

  // ── Вооружён определённым оружием (wdbc-h1bx) ───────────────────────────
  // Элитный архетип «Малеарий» требует быть вооружённым метеоритным молотом.
  // Код спрашивал у надетого оружия имя «Meteor Hammer» и не находил его
  // никогда: документ в паке называется «Метеоритный Молот», без английской
  // половины — и так названы все четырнадцать соседей по папке, у оружия здесь
  // принято русское имя, в отличие от Черт и Талантов.
  //
  // Ключ снимает зависимость от названия и заодно чинит вторую половину бага:
  // проверка по имени не признала бы СИЛОВОЙ Метеоритный Молот, хотя книга
  // говорит про метеоритный молот вообще. Оружие выдаёт ключ, пока НАДЕТО
  // (isItemActive у weapon — это system.equipped), поэтому «вооружён» остаётся
  // вопросом к актору, а не к названию предмета.
  "weapon.meteorHammer": {
    label: "Вооружён метеоритным молотом (обычным или силовым)",
    source: "Метеоритный Молот / Силовой Метеоритный Молот (Основная книга, таблица рукопашного оружия)",
    reader: "module/combat/recoil-item-bonuses.mjs — malaeriusActive() (элитный архетип «Малеарий»)"
  },

  // ── Иммунитет к Страху, общий (wdbc-m7we) ───────────────────────────────
  // Иммунитет к Страху умела ровно одна подсистема — Саркофаг Дредноута, и
  // её имя (sarcophagus.autoPassFear) на другой предмет не повесишь. Дар
  // «Инфернальная Воля» обещал иммунитет текстом, а система продолжала
  // требовать тест. Читатель существовал, не хватало общего имени.
  "fear.immune": {
    label: "Иммунитет к Страху: любой тест Страха проходится автоматически",
    source: "Мутация: Infernal Will / Инфернальная Воля (Общие мутации)",
    reader: "module/combat/fear.mjs — _executeFearRoll (autoPass, FEAR_IMMUNE_FLAG)"
  },

  // ── Страх и Машины (стр. 53) ─────────────────────────────────────────────
  // «Машины без свободы воли (Сервиторы, Сервочерепа) для механик Страха и
  // Шока бросают на I вместо W». Не Черта Machine: Техножрец с ней мыслит
  // как человек. Поэтому своё имя, которое ставится тем, кто действует по
  // программе, — Черте Сервочереп, будущему Сервитору, NPC вручную.
  "shock.mindKiller": {
    label: "Убийца Разума: −½I (окр.▼) от бросков на Шок",
    source: "Талант: Mind Killer / Убийца Разума (Смелость, Основная книга)",
    reader: "module/rules/mind-killer.mjs mindKillerShockReduction() — module/combat/fear.mjs _executeFearRoll и rollInfernalWillShockDetailed"
  },
  "fear.machineMind": {
    label: "Машина без свободы воли: тесты Страха и выхода из Шока — на Int вместо W",
    source: "Черта: Servoskull / Сервочереп (Основная книга, «Страх и Машины», стр. 53)",
    reader: "module/combat/fear.mjs — fearChar (_executeFearRoll, rollShockRecovery, postShockRecoveryPrompt) + sheets/tabs/disorders.mjs::openFearDialog"
  },

  // ── Опознание способности на акторе (wdbc-iadw) ─────────────────────────
  // Полсотни Талантов, Черт и Мутаций опознавались в коде по литеральному
  // имени: itemHasName(i, "Bone Song"). Переименование предмета в компендиуме
  // молча выключало механику — ни один гейт не краснел, в консоль ничего не
  // шло, заметить можно было только за столом.
  //
  // Здесь связь переведена на ключ: предмет несёт запись Конструктора
  // «Возможность», код спрашивает ключ (module/rules/ability-by-key.mjs).
  // Ключ не зависит ни от названия по-русски и по-английски, ни от того,
  // Талант это, Черта или Мутация.
  //
  // Проверка по имени пока остаётся рядом и идёт ПЕРВОЙ — см. подробное
  // обоснование в шапке ability-by-key.mjs (приём «новое рядом со старым»
  // плюс цена: разбор имени идёт по кэшу, сборка правил — нет).
  "ability.adjutant": {
    label: "Адъютант: даёт своему Командиру переброс, а не себе",
    source: "Adjutant / Адъютант (packs-src/talents/Лидерство)",
    reader: "module/rules/adjutant.mjs hasAdjutant()"
  },
  "ability.adrenalineRush": {
    label: "Прилив Адреналина: раз за бой за Очко Бесчестия вернуть все потраченные Реакции",
    source: "Adrenaline Rush / Прилив Адреналина (packs-src/talents/Избегание)",
    reader: "module/combat/adrenaline-rush.mjs hasAdrenalineRush()"
  },
  "ability.assassinStrike": {
    label: "Удар Ассасина: раз в Раунд после рукопашной атаки тест Акробатики и отскок",
    source: "Assassin Strike / Удар Ассасина (packs-src/talents/Рукопашные)",
    reader: "module/combat/assassin-strike.mjs hasAssassinStrike()"
  },
  "ability.avatarOfSlaughter": {
    label: "Аватар Резни: раз за бой отметить противника кровожадностью",
    source: "Avatar of Slaughter / Аватар Резни (packs-src/traits/Элитные_архетипы)",
    reader: "module/combat/avatar-of-slaughter.mjs hasAvatarOfSlaughter()"
  },
  "ability.boneSong": {
    label: "Костяная Песня: Полное действие — починка психокостяной техники в радиусе W м",
    source: "Bone Song / Костяная Песня (packs-src/talents/Певцы_Кости)",
    reader: "module/combat/bone-song.mjs hasBoneSong()"
  },
  "ability.bowToTheAudience": {
    label: "Поклон Публике: за 3 ОД тест Внимания против нескольких противников сразу",
    source: "Bow to the Audience / Поклон Публике (packs-src/talents/Арлекины___Солитер)",
    reader: "module/combat/bow-to-audience.mjs hasBowToAudience()"
  },
  "ability.butchersNails": {
    label: "Гвозди Мясника: вход в Ярость без лимита за бой; в Ярости Hatred (Все!); Помеха на выход из Ярости; вне Ярости −10 на социальные тесты и манифестацию; непоглощённый урон, оскорбление или угроза — тест W+10 или Ярость; у Псайкера Прорыв на каждой успешной манифестации",
    source: "Butcher's Nails / Гвозди Мясника (packs-src/traits/Элитные_архетипы)",
    reader: "module/combat/frenzy.mjs hasButchersNails(); module/rules/khorne-berserker.mjs (источник правил khorneBerserker, nailsForcePeril); module/rules/predicates.mjs::hatredTargetsOf; module/combat/rage-behavior.mjs::rollExit; module/combat/khorne-berserker.mjs (карточка срыва); module/sheets/tabs/psychic.mjs (Прорыв) — Sahara 1-54b9"
  },
  "ability.unstoppableWrath": {
    label: "Неостановимый Гнев: раз в Раунд T+0 — игнорировать Критические Эффекты ранений, Оглушения, Усталости и Смерти (кроме Кровотечения); Смерть — раз за бой",
    source: "Unstoppable Wrath / Неостановимый Гнев (packs-src/traits/Элитные_архетипы)",
    reader: "module/combat/crit-talents-actions.mjs::useUnstoppableWrath, module/combat/crit-talents.mjs (кнопка и гашение), module/rules/khorne-berserker.mjs::wrathKeeps (Sahara 1-54b9)"
  },
  "ability.forHeCaresNot": {
    label: "Ему Не Важно: +20 на Полную Атаку, пока кровоточит; одна доп. Реакция только на Яростный Штурм",
    source: "For He Cares Not / Ему Не Важно (packs-src/talents/Элитные_архетипы)",
    reader: "module/rules/khorne-berserker.mjs::forHeCaresNotBonus (через rules/berserker-talents.mjs::meleeBaseBonus), module/combat/khorne-berserker.mjs::payFuriousReaction (sheets/attack/dialog.mjs) — Sahara 1-54b9"
  },
  "ability.redStreak": {
    label: "Красная Полоса: свободное действие — 1 непоглощаемый R урон себе и (по желанию) Кровотечение",
    source: "Red Streak / Красная Полоса (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/khorne-berserker.mjs::useRedStreak (кнопка вкладки БОЙ) — Sahara 1-54b9"
  },
  "ability.paintItRed": {
    label: "Окрась Всё в Красный: рукопашное R-оружие — Экстремальный Урон от 8 на любом кубике; Критические Эффекты всегда с Кровотечением",
    source: "Paint It Red / Окрась Всё в Красный (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/attack.mjs::rollExtremeDamage (wp.paintItRed), module/combat/damage.mjs, module/combat/khorne-berserker.mjs::paintItRedBleeds — Sahara 1-54b9"
  },
  "ability.temperedInBlood": {
    label: "Закалённое в Крови: R-оружие, нанёсшее урон, до конца боя нельзя выбить, вырвать или уничтожить (метка «Уничтожено» снимается из любой правки); выбить нельзя именно его, другое оружие — можно",
    source: "Tempered in Blood / Закалённое в Крови (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/khorne-berserker.mjs::temperedOnDamage (damage.mjs), module/rules/khorne-berserker.mjs::temperedRules (источник khorneBerserker → combat.cannotBeDisarmed / combat.someWeaponsUndisarmable), stripTemperedDestroy ← module/combat/khorne-berserker.mjs::temperedGuardDestroy (hooks.mjs preUpdateItem) — Sahara 1-54b9"
  },
  "ability.bloodOffering": {
    label: "Кровавое Подношение: убив R-оружием, следующее попадание им — +½Cor.b Dmg и Освящённое; метка теряется за Cor.b Ходов без попаданий",
    source: "Blood Offering / Кровавое Подношение (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/khorne-berserker.mjs::registerKhorneKill, ::bloodOfferingForAttack, ::consumeBloodOffering, ::khorneTurnEnd (module/sheets/tabs/body.mjs, module/combat/attack.mjs, module/hooks.mjs) — Sahara 1-54b9"
  },
  "ability.skullOffering": {
    label: "Подношение Черепов: убив достойного противника в рукопашной, Реакцией обезглавить труп — +2 Dmg ко всему рукопашному урону до конца боя",
    source: "Skull Offering / Подношение Черепов (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/khorne-berserker.mjs::registerKhorneKill, ::claimSkullOffering, module/rules/khorne-berserker.mjs::skullOfferingBonus (module/combat/attack.mjs) — Sahara 1-54b9"
  },
  "ability.harbingerOfHeresy": {
    label: "Предвестник Ереси: ×10 целей социального воздействия, переброс провала за Очко Бесчестия с +10, обращение NPC (Charm+0 против W+0) и Правоверный (Очко и Charm+10, +30 на сопротивление убеждению)",
    source: "Harbinger of Heresy / Предвестник Ереси (packs-src/traits/Элитные_архетипы)",
    reader: "module/rules/dark-apostle.mjs::harbingerTargetMult (rules/leadership-talents.mjs::commandCapacity, rules/inspire-wrath.mjs::inspireWrathAudience), ::harbingerRerollBonus (module/hooks.mjs, меню Очков), ::faithfulResistBonus (module/sheets/actor-sheet.mjs::_resolveOpposedAuto), module/combat/dark-apostle.mjs::convertNpc, ::makeFaithful — Sahara 1-54b9"
  },
  "ability.darkDevotion": {
    label: "Тёмное Поклонение: Очко Бесчестия — соорудить монумент Разрушительным Силам (запись и карточка; бонусы к ритуалам назначает ГМ)",
    source: "Dark Devotion / Тёмное Поклонение (packs-src/traits/Элитные_архетипы)",
    reader: "module/combat/dark-apostle.mjs::buildMonument (кнопка вкладки БОЙ) — Sahara 1-54b9"
  },
  "ability.truePrayer": {
    label: "Истинная Молитва: полудействие, For.Lore (Heresy)+0 — восстановить одно потраченное Очко Бесчестия (только в бою)",
    source: "True Prayer / Истинная Молитва (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/dark-apostle.mjs::useTruePrayer (кнопка вкладки БОЙ) — Sahara 1-54b9"
  },
  "ability.layOnHands": {
    label: "Возложение Рук: Порча добровольной цели до Порога Мутации (не выше Cor Апостола), три броска Апостола с его Inf и выбор мутации, раз в месяц на цель",
    source: "Lay On Hands / Возложение Рук (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/dark-apostle.mjs::useLayOnHands, ::performLayOnHands (module/combat/gm-relay.mjs, запись layOnHands), module/rules/dark-apostle.mjs::layOnHandsPlan, ::layOnHandsPool — Sahara 1-54b9"
  },
  "ability.litanyOfChaos": {
    label: "Литания Хаоса: Очко Бесчестия — бонус Бога подчинённым под Командным Присутствием до конца боя (Extreme (9), +30 на Командование, автопроход Трудного Ландшафта, Frenzy и Hatred (Все!), Fanatic)",
    source: "Litany of Chaos / Литания Хаоса (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/dark-apostle.mjs::useLitanyOfChaos, ::performLitanyBlessing, ::clearLitanyOnCombatEnd (module/hooks.mjs), module/rules/dark-apostle.mjs::darkApostleRules, ::litanyGivesExtreme (module/combat/attack.mjs, module/rules/squad-roles.mjs), ::litanyAutoPassesTerrain (module/combat/movement-terrain.mjs) — Sahara 1-54b9"
  },
  "ability.martyr": {
    label: "Мученик: полное действие, For.Lore (Heresy)+0 — Правоверный в поле зрения гибнет, на его месте демон под контролем ГМа (4+ Успеха — демона называет Апостол)",
    source: "Martyr / Мученик (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/dark-apostle.mjs::useMartyr, ::finishMartyr, ::performMartyrSummon (module/combat/gm-relay.mjs, запись martyrSummon) — Sahara 1-54b9"
  },
  "ability.mortalInstrument": {
    label: "Смертный Инструмент: раз в сессию, Очко Бесчестия — помощь Богов (мистический щит от смертельного удара, мутация, демоны), ответ выбирает ГМ",
    source: "Mortal Instrument / Смертный Инструмент (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/dark-apostle.mjs::useMortalInstrument, ::grantMortalShield, ::mortalShieldOnDamage (module/combat/damage.mjs) — Sahara 1-54b9"
  },
  "ability.singleMindedHunter": {
    label: "Целеустремлённый Охотник: Психопатия на Тяжести 0 (не ниже 0) при получении Черты, Помеха на тесты Command, Charm, Deceive и Inquiry",
    source: "Single-Minded Hunter / Целеустремлённый Охотник (packs-src/traits/Элитные_архетипы)",
    reader: "module/sheets/tabs/disorders.mjs::grantStartingDisorder (name, скрипт «При выдаче» записи Черты), module/rules/master-of-executions.mjs::hunterHindranceApplies (module/sheets/actor-sheet.mjs::_showSkillRollDialog, module/sheets/squad-sheet.mjs::_commandRoll и ::_briefingRoll — Помеха выбрана заранее; ::hunterHindranceReroll — Сплотить (module/sheets/squad-sheet.mjs::_rallyAttempt) и Вдохновить Гнев (module/combat/inspire-wrath.mjs::startInspireWrath) бросают с Помехой сами) — Sahara 1-54b9, task-fef6"
  },
  "ability.hunterSight": {
    label: "Взор Охотника: души в зоне Unnatural Senses и их грубая сила по Inf (шёпот владельцу и ГМу)",
    source: "Hunter Sight / Взор Охотника (packs-src/traits/Элитные_архетипы)",
    reader: "module/combat/master-of-executions.mjs::useHuntersSight, ::huntersSightRows (кнопка вкладки БОЙ), module/rules/master-of-executions.mjs::soulTier, ::unnaturalSensesRange — Sahara 1-54b9"
  },
  "ability.mistwalker": {
    label: "Туманоходец: телепорт на P.b м раз в Раунд, запрет в Терминаторской броне и Экзо-Костюме, «не дальше от достойной цели», выход из Захвата",
    source: "Mistwalker / Туманоходец (packs-src/traits/Элитные_архетипы)",
    reader: "module/combat/master-of-executions.mjs::prepareMistwalker (module/combat/talent-move.mjs::declareTalentMove — пункт «Движение по Таланту»), module/rules/master-of-executions.mjs::wearsTerminatorOrExo, ::mistwalkerAnchorOk; сам телепорт — module/rules/talent-moves.mjs, module/combat/token-teleport.mjs — Sahara 1-54b9"
  },
  "ability.mistLeap": {
    label: "Туманный Прыжок: за Очко Трофеев телепорт в базовый контакт с выцеленной добычей из зоны Unnatural Senses, считается Натиском",
    source: "Mist Leap / Туманный Прыжок (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/master-of-executions.mjs::prepareMistLeap (module/combat/talent-move.mjs::declareTalentMove), module/rules/master-of-executions.mjs::baseContactPoint, ::unnaturalSensesRange; Очко Трофеев — module/rules/trophy-points.mjs; Натиск — system.meleeBase \"charge\", module/combat/free-shot.mjs::chargeAttackGate — Sahara 1-54b9"
  },
  "ability.mistSavior": {
    label: "Спаситель Туманов: обмен местами с согласным или Беспомощным союзником при телепорте Туманоходца и после перехвата удара Fanatic",
    source: "Mist Savior / Спаситель Туманов (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/master-of-executions.mjs::prepareMistwalker, ::fanaticSavior, ::sendAllyToSpot, ::performSaviorSwapWrite (module/combat/gm-relay.mjs, запись saviorSwap; кнопка карточки атаки — module/combat/attack-card.mjs::fanaticInterceptSection) — Sahara 1-54b9"
  },
  "ability.rubricOfAhriman": {
    label: "Рубрика Аримана: два броска на Варп-Прорыв (берётся меньший) и на Мутации; тест W−30 открывает выбор мутации из всей таблицы",
    source: "Rubric of Ahriman / Рубрика Аримана (packs-src/traits/Элитные_архетипы)",
    reader: "module/combat/rubric-sorcerer.mjs::rollPeril, ::rollChoiceTest (module/sheets/tabs/psychic.mjs, module/combat/calm-warp.mjs, module/sheets/tabs/mutations.mjs::rollMutationOrGift); Прорыв при провале ритуала — module/apps/ritual-cast.mjs::ritualFailure → rules/rubric-sorcerer.mjs::ritualPerilPick (остаток PR #596) — Sahara 1-54b9"
  },
  "ability.golemMaster": {
    label: "Повелитель Големов: 8 душ; Голем Рубрики — средний Миньон-демон с фиксированной Лояльностью 30; вселение 9 часов и тест For.Lore(Warp)−10",
    source: "Golem Master / Повелитель Големов (packs-src/traits/Элитные_архетипы)",
    reader: "module/combat/rubric-sorcerer.mjs::startGolemCreation, ::spawnGolem, module/rules/rubric-sorcerer.mjs::soulsFree, module/rules/minion-build.mjs::minionLoyalty; 9 часов обряда — в Календарь (advanceRiteClock) — Sahara 1-54b9"
  },
  "ability.shieldOfRubric": {
    label: "Щит Рубрики: встроенный чародейский щит-купол 1-50 без перегрузки, пока есть Черта",
    source: "Shield of Rubric / Щит Рубрики (packs-src/traits/Элитные_архетипы)",
    reader: "module/combat/trait-shield.mjs::syncTraitShields (module/hooks.mjs, createItem/deleteItem; module/combat/rubric-sorcerer.mjs::syncRubricShield — прежнее имя) — Sahara 1-54b9"
  },
  "ability.infernalShells": {
    label: "Инфернальные Снаряды: за час 24 болта (единица боеприпаса) переделываются в Инферно-болты Тзинча",
    source: "Infernal Shells / Инфернальные Снаряды (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/rubric-sorcerer.mjs::useInfernalShells (кнопка вкладки БОЙ; час резьбы — в Календарь) — Sahara 1-54b9"
  },
  "ability.nexusOfSouls": {
    label: "Узы Душ: связанный Голем действует в Инициативу колдуна и служит его Псайбером — носителем манифестации колдуна (rules/psychic-vessel.mjs; чувства и телепатия — на столе)",
    source: "Nexus Of Souls / Узы Душ (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/rubric-sorcerer.mjs::bindNexus (+ setPsychicVessel), ::syncNexusInitiatives (module/hooks.mjs, createCombatant/updateCombatant) — Sahara 1-54b9, psyber"
  },
  "ability.psychicEcho": {
    label: "Психическое Эхо: раз в Ход после успешной манифестации Голем автоматически проходит следующий тест Регенерации и лечит вдвое больше",
    source: "Psychic Echo / Психическое Эхо (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/rubric-sorcerer.mjs::usePsychicEcho, ::regenerationTurnStart, ::psychicEchoButtonHtml (module/sheets/tabs/psychic.mjs) — Sahara 1-54b9"
  },
  "ability.sekhmet": {
    label: "Сехмет: Голем в Терминаторских Доспехах — +10 WS и S, аблативные Раны брони в Раны, Regeneration 6",
    source: "Sekhmet / Сехмет (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/rubric-sorcerer.mjs::buildGolemData, ::startGolemCreation — Sahara 1-54b9"
  },
  "ability.rebornInDust": {
    label: "Возрождён во Прахе: полное действие, Очко Бесчестия и психотест W−20 в Усиленном режиме — разбитый Голем встаёт с Ранами, равными Успехам, в Ступоре",
    source: "Reborn in Dust / Возрождён во Прахе (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/rubric-sorcerer.mjs::useRebornInDust, ::clearRebornStupor — Sahara 1-54b9"
  },
  "ability.conjureWraith": {
    label: "Вызвать Психокость: Полное действие — создать психокостяной предмет",
    source: "Conjure Wraith / Вызвать Психокость (packs-src/talents/Певцы_Кости)",
    reader: "module/combat/conjure-wraith.mjs hasConjureWraith()"
  },
  "ability.dancingAmongTheFire": {
    label: "Танец Среди Огня: преимущество при Уклонении",
    source: "Dancing Among The Fire / Танец Среди Огня (packs-src/talents/Азуриани)",
    reader: "module/rules/dodge-advantage.mjs hasDancingAmongTheFire()"
  },
  "ability.deadlyEffectiveness": {
    label: "Смертоносная Эффективность: убийство после финта даёт +2 ОД и доп. атаку",
    source: "Deadly Effectiveness / Смертоносная Эффективность (packs-src/aeldari-talents/Элитные_архетипы)",
    reader: "module/combat/deadly-effectiveness.mjs hasDeadlyEffectiveness()"
  },
  "ability.deathDance": {
    label: "Смертельный Танец: раз за битву перераспределить попадания натиска",
    source: "Death Dance / Смертельный Танец (packs-src/talents/Азуриани)",
    reader: "module/combat/death-dance.mjs hasDeathDance()"
  },
  "ability.determinationToFight": {
    label: "Решительность Сражаться: своя механика продолжения боя",
    source: "Determination To Fight / Решительность Сражаться (packs-src/aeldari-talents/Элитные_архетипы)",
    reader: "module/rules/determination-to-fight.mjs hasDeterminationToFight()"
  },
  "ability.dominator": {
    label: "Покоритель: своя механика подчинения",
    source: "Dominator / Покоритель (packs-src/talents/Оккультист)",
    reader: "module/rules/dominator.mjs hasDominator()"
  },
  "ability.abominableHitReaction": {
    label: "Отвратная Физиология (Чумной Десантник): после попадания, до урона, Реакция и T+30 — весь урон от этого противника уменьшается на Успехи до начала следующего Хода; сведён к нулю — тест Страха (1) противнику",
    source: "Abominable Physiology / Отвратная Физиология (packs-src/traits/Элитные_архетипы/Чумной_Десантник; не Черта Наги)",
    reader: "module/combat/plague-marine.mjs::abominableOnHit, module/rules/plague-marine.mjs hasAbominableReaction()"
  },
  "ability.infectiousMiasma": {
    label: "Заразные Миазмы: раз за бой за Очко Бесчестия 1d5+1 Ходов в начале Хода носителя все не посвящённые Нурглу в 7 м получают 1d10 C Toxic(0); выжившие враги — T+0 или заражение",
    source: "Infectious Miasma / Заразные Миазмы (packs-src/traits/Элитные_архетипы/Чумной_Десантник)",
    reader: "module/combat/plague-marine.mjs::activateInfectiousMiasma, module/rules/plague-marine.mjs hasInfectiousMiasma()"
  },
  "ability.plagueGardener": {
    label: "Чумной Садовник: любая способность, вызывающая заражение, позволяет выбрать, какой из своих болезней заразить цель",
    source: "Plague Gardener / Чумной Садовник (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/plague-marine.mjs::infectVictims, module/rules/plague-marine.mjs hasPlagueGardener()"
  },
  "ability.rotsmith": {
    label: "Кузнец Гнили: за 5 минут заразить нож или отрубленную голову; через 7 часов — чумной нож или Моровая граната",
    source: "Rotsmith / Кузнец Гнили (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/plague-marine.mjs::startRotsmith, module/rules/plague-marine.mjs hasRotsmith()"
  },
  "ability.bileSpit": {
    label: "Жёлчный Плевок: плевок кислотой получает +1d5 к Pen; получивший урон и выживший в конце боя — T+0 или заражение",
    source: "Bile Spit / Жёлчный Плевок (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/plague-marine.mjs::bileSpitPenBonus, module/rules/plague-marine.mjs hasBileSpit()"
  },
  "ability.gloriousRust": {
    label: "Славная Ржавчина: не мистические предметы Poor.Q, носимые 7+ часов, считаются Good.Q; нормальные, пробывшие 7 дней, становятся Poor.Q",
    source: "Glorious Rust / Славная Ржавчина (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/plague-marine.mjs::gloriousRustClock, module/rules/plague-marine.mjs hasGloriousRust()"
  },
  "ability.blessedWithPus": {
    label: "Благословенный Гноем: касание голой кожи — 1d10 C Toxic(0) и заражение в конце боя; иммунитет к Горению и Corrosive (записи Черты); Помеха на тесты окна «Борьба» против носителя (module/combat/grapple.mjs::blessedWithPusDisadvantage), на атаку приёмом «Захват» по нему (::blessedWithPusAttackReroll), на Уклонение от его атаки «Захват» (::blessedWithPusDefenceReroll) и на сопротивление его приёмам Борьбы (grappleTechDef.resistHindrance → module/combat/opposed-contest.mjs::resolveResistClick) — Sahara task-234f",
    source: "Blessed with Pus / Благословенный Гноем (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/plague-marine.mjs::blessedTouch, module/rules/plague-marine.mjs hasBlessedWithPus()"
  },
  "ability.walkingWasteland": {
    label: "Ходячая Пустошь: непоглощённый урон в бою (или 1 непоглощаемого R урона себе) заражает местность вокруг на 7 дней",
    source: "Walking Wasteland / Ходячая Пустошь (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/plague-marine.mjs::processWastelandRequest, module/combat/plague-marine.mjs::startWasteland, module/regions/wasteland-zone.mjs, module/rules/plague-marine.mjs hasWalkingWasteland()"
  },
  "ability.dirgeOfDespair": {
    label: "Песнь Отчаянья: до начала следующего Хода звуковое оружие получает Оглушающее (3) и урон 0",
    source: "Dirge of Despair / Песнь Отчаянья (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/noise-marine.mjs hasDirgeOfDespair()"
  },
  "ability.distilledTorment": {
    label: "Дистиллированная Мука: убитого звуковым оружием за Реакцию обратить в пыль и сделать дозу наркотика",
    source: "Distilled Torment / Дистиллированная Мука (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/distilled-torment.mjs hasDistilledTorment()"
  },
  "ability.nectarOfTheGods": {
    label: "Нектар Богов: иммунитет к пост-эффектам наркотиков; зависим только от последнего принятого",
    source: "Nectar Of The Gods / Нектар Богов (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/noise-marine.mjs hasNectarOfTheGods()"
  },
  "ability.painIsPleasure": {
    label: "Боль Это Наслаждение: непоглощённый урон снимает 1 Усталости и даёт +10 на все тесты до конца следующего Хода (макс. +30)",
    source: "Pain Is Pleasure / Боль Это Наслаждение (packs-src/talents/Элитные_архетипы)",
    reader: "module/rules/noise-marine.mjs hasPainIsPleasure(), module/combat/noise-marine.mjs::painIsPleasureOnDamage"
  },
  "ability.singForMe": {
    label: "Спой Мне!: 15 минут пытки беспомощной жертвы, Interrogate+0 против W+0; награда — Очко Бесчестия и снятие Усталости",
    source: "Sing For Me! / Спой Мне! (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/noise-marine.mjs hasSingForMe(), module/combat/gm-relay.mjs (singForMeDamage/singForMeBoon)"
  },
  "ability.wallOfDiscord": {
    label: "Стена Диссонанса: за полудействие и Очко Бесчестия сбить с ног и отбросить врагов в радиусе Cor.b×2 м",
    source: "Wall of Discord / Стена Диссонанса (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/noise-marine.mjs hasWallOfDiscord(), module/combat/gm-relay.mjs (wallPush)"
  },
  "ability.dreadWail": {
    label: "Грозный Вопль: раз за бой за Очко Бесчестия усилить звуковое оружие брони",
    source: "Dread Wail / Грозный Вопль (packs-src/traits/Элитные_архетипы)",
    reader: "module/combat/dread-wail.mjs hasDreadWail()"
  },
  "ability.electrovigour": {
    label: "Электрорвение: своя механика Техномистика",
    source: "Electrovigour / Электрорвение (packs-src/talents/Техномистик)",
    reader: "module/rules/electrovigour.mjs hasElectrovigour()"
  },
  "ability.enjoyment": {
    label: "Наслаждение: Талант друкхари, своя механика на страданиях цели",
    source: "Enjoyment / Наслаждение (packs-src/talents/Друкхари)",
    reader: "module/combat/enjoyment.mjs hasEnjoyment()"
  },
  "ability.eternalWarrior": {
    label: "Вечный Воин: смерть в Ярости даёт бесплатное Чудесное Спасение раз за сессию",
    source: "Eternal Warrior / Вечный Воин (packs-src/mutations/Дары_Богов)",
    reader: "module/combat/eternal-warrior.mjs hasEternalWarrior()"
  },
  "ability.flipBelt": {
    label: "Ремень Кувырков: бонус к тестам отскока и уклонения",
    source: "Flip Belt / Ремень Кувырков (packs-src/gear/Мобильность)",
    reader: "module/combat/recoil-item-bonuses.mjs — бонус снаряжения к отскоку"
  },
  "ability.frenzy": {
    label: "Ярость: вход в Ярость и выход по тесту W",
    source: "Frenzy / Ярость (packs-src/talents/Берсерк); у Модуля Агрессии (имплант Скитариев) выдаётся настоящим Талантом — несёт эту же запись",
    reader: "module/combat/frenzy.mjs hasFrenzyTalent()"
  },
  // ── Ярость: снятие штрафа −20 к BS (Модуль Агрессии Best.Q, focused-wrath-20-bs п.3) ──
  "rage.noBsPenalty": {
    label: "В Ярости нет штрафа −20 к тестам BS (стрельба и прочие тесты на BS); штрафы к I и F Ярости остаются, F снимает Cold Fury",
    source: "Aggression Module / Модуль Агрессии, Best.Q: «убирает штраф к BS в Ярости» (корбук, Бионика и Кибернетика, стр. 263-275)",
    reader: "module/rules/rage.mjs RAGE_NO_BS_PENALTY — вытесняет правило rage.penalty.bs (module/rules/item-rules.mjs CAPABILITY_OVERRIDES: тесты на BS через конвейер правил); module/sheets/attack/mods.mjs — строка «Ярость: −20 BS» окна стрельбы"
  },
  "rage.avoidWithoutLimit": {
    label: "В Ярости персонаж может совершать Избегания без обычных ограничений (Уклонение и Парирование не закрыты Яростью)",
    source: "Aggression Module / Модуль Агрессии: «способность совершать Избегания в Ярости без обычных ограничений» (корбук, Бионика и Кибернетика, стр. 263-275)",
    reader: "module/rules/rage-behavior.mjs::hasFreeRageAvoidance → rageAvoidanceVerdict — снимает запрет Избеганий Ярости (combat/full-attack-lock.mjs::avoidanceVerdict, combat/rage-behavior.mjs::rageAvoidanceRefusal)"
  },
  "rage.exitAutoSuccess": {
    label: "Тест выхода из Ярости проходится автоматически (без броска)",
    source: "Aggression Module / Модуль Агрессии: «автоматический Успех на тестах для выхода из Ярости» (корбук, Бионика и Кибернетика, стр. 263-275)",
    reader: "module/rules/rage-behavior.mjs::hasRageExitAutoSuccess → combat/rage-behavior.mjs::attemptRageExit — кнопка «Выйти из Ярости» снимает Ярость без броска (одна попытка в Ход действует и здесь)"
  },
  "ability.fullyArmed": {
    label: "Во Всеоружии: своя механика владения оружием",
    source: "Fully Armed / Во Всеоружии (packs-src/traits/Fully_Armed___Во_Всеоружии_OE7RGbEDpe5iadIq.json)",
    reader: "module/combat/fully-armed.mjs hasFullyArmed()"
  },
  "ability.halfStep": {
    label: "Полушаг: доступно действие Полушага в меню Движения",
    source: "Half-Step / Полушаг (packs-src/talents/Скорость)",
    reader: "module/combat/movement-actions.mjs — пункт меню Движения"
  },
  "ability.justTheLight": {
    label: "Лишь Свет: Талант Солитера, своя механика уклонения от внимания",
    source: "Just the Light / Лишь Свет (packs-src/talents/Арлекины___Солитер)",
    reader: "module/combat/just-the-light.mjs hasJustTheLight()"
  },
  "ability.lastActor": {
    label: "Последний Актёр: Талант Солитера, своя механика финального выхода",
    source: "Last Actor / Последний Актёр (packs-src/talents/Арлекины___Солитер)",
    reader: "module/combat/last-actor.mjs hasLastActor()"
  },
  "ability.lordOfTheExodites": {
    label: "Повелитель Экзодитов: бонусы к тестам Морали подчинённых",
    source: "Lord of the Exodites / Повелитель Экзодитов (packs-src/aeldari-traits/Элитные_архетипы_Эльдар)",
    reader: "module/combat/lord-of-exodites.mjs hasLordOfExodites()"
  },
  "ability.malearius": {
    label: "Малеарий: с метеоритным молотом и лёгкой бронёй — двойные прыжки и доп. Реакция",
    source: "Malearius / Малеарий (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/recoil-item-bonuses.mjs malaeriusActive()"
  },
  "ability.oneAgainstAHundred": {
    label: "Один Против Сотни: своя механика боя против многих",
    source: "One Against A Hundred / Один Против Сотни (packs-src/aeldari-talents/Элитные_архетипы)",
    reader: "module/rules/one-against-a-hundred.mjs hasOneAgainstAHundred()"
  },
  "ability.preservation": {
    label: "Защита: Талант Певцов Кости, своя механика сохранения",
    source: "Preservation / Защита (packs-src/talents/Певцы_Кости)",
    reader: "module/combat/preservation.mjs hasPreservation()"
  },
  "ability.reformationSong": {
    label: "Песня Изменений: Талант Певцов Кости, перестройка психокости",
    source: "Reformation Song / Песня Изменений (packs-src/talents/Певцы_Кости)",
    reader: "module/combat/reformation-song.mjs hasReformationSong()"
  },
  "ability.resplendentRaiment": {
    label: "Блистательные Одеяния: Дар Слаанеш, своя механика облика",
    source: "Resplendent Raiment / Блистательные Одеяния (packs-src/mutations/Дары_Богов)",
    reader: "module/combat/resplendent-raiment.mjs hasResplendentRaiment()"
  },
  "ability.salto": {
    label: "Сальто: бонус к отскоку и уклонению",
    source: "Salto / Сальто (packs-src/talents/Избегание)",
    reader: "module/combat/recoil-item-bonuses.mjs — бонус Таланта к отскоку"
  },
  "ability.skillfulTorture": {
    label: "Искусная Пытка: своя механика допроса и Очков Боли",
    source: "Skillful Torture / Искусная Пытка (packs-src/talents/Таланты_Боли)",
    reader: "module/apps/skillful-torture.mjs hasSkillfulTorture()"
  },
  "ability.snapshot": {
    label: "Выстрел Навскидку: стрельба реакцией без обычных штрафов",
    source: "Snapshot / Выстрел Навскидку (packs-src/talents/Избегание)",
    reader: "module/combat/snapshot.mjs hasSnapshot()"
  },
  "ability.songOfSwiftness": {
    label: "Песня Стремительности: Талант Певцов Кости, ускорение психокости",
    source: "Song of Swiftness / Песня Стремительности (packs-src/talents/Певцы_Кости)",
    reader: "module/combat/song-of-swiftness.mjs hasSongOfSwiftness()"
  },
  "ability.spiritTalk": {
    label: "Духовный Разговор: Талант Певцов Кости, речь с духами психокости",
    source: "Spirit Talk / Духовный Разговор (packs-src/talents/Певцы_Кости)",
    reader: "module/combat/spirit-talk.mjs hasSpiritTalk()"
  },
  "ability.sweetCacophony": {
    label: "Сладкая Какофония: усиление Грозного Вопля",
    source: "Sweet Cacophony / Сладкая Какофония (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/dread-wail.mjs hasSweetCacophony()"
  },
  "ability.middleOfTheHunt": {
    label: "Середина Охоты: Талант Лесного Владыки, своя механика преследования",
    source: "The Middle of the Hunt / Середина Охоты (packs-src/aeldari-talents/Элитные_архетипы)",
    reader: "module/combat/middle-of-the-hunt.mjs hasMiddleOfTheHunt()"
  },
  "ability.voiceOfGod": {
    label: "Глас Божий: своя механика приказов и Командования",
    source: "Voice of God / Глас Божий (packs-src/talents/Лидерство)",
    reader: "module/combat/voice-of-god.mjs hasVoiceOfGod()"
  },
  // ── МЕТКИ БОГОВ ХАОСА (wdbc-f7fn) ────────────────────────────────────────
  // Отдельная от Покровительства сущность, и книга различает их прямо: в
  // таблице модификаторов Призыва (корбук, «VI. МИСТИКА → РИТУАЛЫ») стоят две
  // РАЗНЫЕ строки — «Персонаж имеет метку бога демона +30» и «Персонаж имеет
  // покровительство (но не метку) бога демона +20». Метка ещё и требование:
  // двенадцать психосил Божественных Дисциплин (Слаанеш 4, Нургл 3, Тзинч 5;
  // у Кхорна психосил нет вовсе) требуют «Метка <Бог>» и для
  // изучения, и для манифестации, и теряется она отдельно от фавора («Если
  // псайкер теряет Метку, он также лишается возможности использовать психосилы
  // требующие ее»).
  //
  // Сама Метка выдаётся предметом-Чертой из packs-src/traits/Метки_Богов —
  // всё, что она даёт по книге (Сверхъестественные характеристики, Таланты),
  // раздаётся записями Конструктора этого предмета. Здесь только ИМЯ факта «на
  // персонаже Метка такого-то», по которому спрашивают требования.
  "mark.khorne": {
    label: "Метка Кхорна",
    source: "Корбук, «I. СОЗДАНИЕ ПЕРСОНАЖА → ОПЫТ и СТАРТОВОЕ СНАРЯЖЕНИЕ»",
    reader: "module/constants/talent-requirements.mjs — атом «Метка <Бог>» в checkRequirement; module/sheets/tabs/psychic.mjs — missingMarkForPower (гейт манифестации)"
  },
  "mark.nurgle": {
    label: "Метка Нургла",
    source: "Корбук, «I. СОЗДАНИЕ ПЕРСОНАЖА → ОПЫТ и СТАРТОВОЕ СНАРЯЖЕНИЕ»",
    reader: "module/constants/talent-requirements.mjs — атом «Метка <Бог>» в checkRequirement; module/sheets/tabs/psychic.mjs — missingMarkForPower (гейт манифестации)"
  },
  "mark.tzeentch": {
    label: "Метка Тзинча",
    source: "Корбук, «I. СОЗДАНИЕ ПЕРСОНАЖА → ОПЫТ и СТАРТОВОЕ СНАРЯЖЕНИЕ»",
    reader: "module/constants/talent-requirements.mjs — атом «Метка <Бог>» в checkRequirement; module/sheets/tabs/psychic.mjs — missingMarkForPower (гейт манифестации)"
  },
  "mark.slaanesh": {
    label: "Метка Слаанеш",
    source: "Корбук, «I. СОЗДАНИЕ ПЕРСОНАЖА → ОПЫТ и СТАРТОВОЕ СНАРЯЖЕНИЕ»",
    reader: "module/constants/talent-requirements.mjs — атом «Метка <Бог>» в checkRequirement; module/sheets/tabs/psychic.mjs — missingMarkForPower (гейт манифестации)"
  },
  // Иммунитет к пыткам (Метка Слаанеш). Единственная реализованная в системе
  // пытка болью — Искусная Пытка друкхари, туда и смотрит читатель; отдельная
  // от mutation.feelsNoPain, у которой свой список эффектов.
  "defence.tortureImmune": {
    label: "Иммунитет к пыткам",
    source: "Метка Слаанеш (корбук); Feels No Pain (Общие мутации)",
    reader: "module/apps/torture.mjs showTortureDialog() — жертва с этим именем не даёт результата"
  },
  // Иммунитет к негативным эффектам болезней (Метка Нургла, task-0469-c5ab).
  // Болезнь (предмет type:"disease") несёт свою механику записями Конструктора —
  // сейчас kind:"charRecovery" (PR #524). Иммунитет гасит болезнь целиком: у
  // носителя она не активна (isItemActive), и её записи в сбор правил не попадают.
  // Возможность читается напрямую с предметов актора, не через hasRuleFlag —
  // isItemActive зовёт сам сбор правил (приём rules/vision-aids.mjs).
  "defence.diseaseCarrier": {
    label: "Носитель болезней: негативные эффекты болезней не действуют (предмет остаётся на листе, записи Конструктора и эффекты выключены), но носитель заражается — болезнь можно подхватить и передать (Чумной Десантник: «может переносить сотни инфекций»)",
    source: "Abominable Physiology / Отвратная Физиология (Чумной Десантник)",
    reader: "module/rules/disease-immunity.mjs actorImmuneToDiseaseEffects() — module/apps/effects.mjs isItemActive(); заражение остаётся доступным: actorImmuneToInfection() не считает эту возможность"
  },
  "defence.diseaseEffectsImmune": {
    label: "Иммунитет к негативным эффектам болезней: предметы-болезни у носителя не действуют (записи Конструктора и эффекты болезни выключены, сам предмет остаётся на листе), и носитель не заражается — кнопка «Заражение» на болезни тест не бросает. Метка Нургла — всегда; Струп — пока препарат принят (основной эффект; срок «1 час» считает Календарь — поле препарата gameMinutes, module/combat/drug-expiry.mjs — или раньше кнопка «Эффект завершён»).",
    source: "Метка Нургла (корбук); Scab / Струп (корбук, стр. 279)",
    reader: "module/rules/disease-immunity.mjs diseaseEffectsSuppressed() — module/apps/effects.mjs isItemActive() (болезнь не активна → rulesFromItemMechanics её записи, в т.ч. charRecovery, не собирает; препарат активен, пока activeEffect.isActive без пост-эффекта); заражение — module/rules/disease-infection.mjs infectionBlockedBy() → module/combat/disease-infection.mjs"
  },
  // Кровь и трупы не считаются Трудным Ландшафтом и не дают штрафа от брызг
  // (Метка Кхорна). Ландшафт покрывается записью kind:"terrainIgnore" самого
  // предмета; здесь остаток — штраф от брызг крови, которого в системе нет.
  "mark.khorne.bloodNoPenalty": {
    label: "Кровь и трупы: ни Трудного Ландшафта, ни штрафа от брызг",
    source: "Метка Кхорна (корбук)",
    reader: "ПРАВИЛО СТОЛА (справка Аудита 04.12.2026): ландшафта «кровь и трупы» система не ведёт — ГМ."
  },
  "ability.mechanicumImplants": {
    label: "Импланты Механикум: полный комплект имплантов (Электро-Графты, Электу-Индукторы, Респираторный Блок, Кибер-Мантия, Катушка Потенции, Черепные Цепи, Ноосферное Подключение), выдаётся установленным; на листе открывается блок Техножреца",
    source: "Mechanicum Implants / Импланты Механикум (packs-src/traits/Элитные_архетипы)",
    reader: "module/sheets/character-context.mjs — context.hasMechImplants; module/combat/warpsmith.mjs::syncMechanicumImplants (хук createItem в module/hooks.mjs) — Sahara 1-54b9"
  },
  "ability.warpforgedPlate": {
    label: "Закалённые Варпом Латы: AP 12 на всех локациях (Черта-броня), регенерация 1 Раны за 20−T.b минут, иммунитет к Кровотечению, ядам, болезням и Бесполезным Конечностям, AP брони против варп-оружия и Горения. Не автоматизировано: «не снять», отсутствие −10 на тонкие манипуляции (в системе штрафа нет), уход только в Апотекарионе",
    source: "Warpforged Plate / Закалённые Варпом Латы (packs-src/traits/Элитные_архетипы)",
    reader: "module/rules/character.mjs (AP 12, wdbc-dg6); module/combat/warpsmith.mjs::warpforgedRegenClock (CONDITION_CLOCK_HANDLERS); module/combat/damage.mjs (armor.apVsWarpFull); module/combat/condition-ticks.mjs::warpforgedBurningAp; poison.immune, immunity.disease и записи kind:\"condition\" immunity на Черте — Sahara 1-54b9"
  },
  "ability.ironCage": {
    label: "Железная Клеть: полное действие, Tech-Use−10 против W+0 демона в Истинной Форме не дальше I.b м — демон заарканен, через W.b часов (Календарь) Сломлен: автоматически проваливает встречные тесты W против Кузнеца, Владычество над ним без броска; Кузнец сдвинулся — клеть спадает",
    source: "Iron Cage / Железная Клеть (packs-src/traits/Элитные_архетипы)",
    reader: "module/combat/warpsmith.mjs::useIronCage, ::ironCageClock, ::releaseCagesOnMove, ::performWarpsmithWrite (module/combat/gm-relay.mjs, запись warpsmith); module/rules/warpsmith.mjs::brokenAutoFail (module/sheets/actor-sheet.mjs::_resolveOpposedAuto), ::findBrokenDominionTarget (module/apps/ritual-cast.mjs) — Sahara 1-54b9"
  },
  "ability.sigilOfDominion": {
    label: "Печать Владычества: Очко Бесчестия, без бросков — железная печать, связанная с духом Сломленного демона; её держатель получает против демона те же преимущества, что Кузнец",
    source: "Sigil of Dominion / Печать Владычества (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/warpsmith.mjs::forgeSigil; module/rules/warpsmith.mjs::holdsSigilFor, ::isBrokenFor — Sahara 1-54b9"
  },
  "ability.cellOfShame": {
    label: "Ячейка Позора: 5 Ходов и For.Lore (Daemons)−20 — Сломленный демон заключён в устройство и навсегда теряет 10 W и 15 Inf; устройство не требует перезарядки, а при его уничтожении демон на свободе (Сломлен, но с волей до Владычества); устройство иммунно к Haywire, Критический Провал вызывает Феномен вместо клина и перегрева",
    source: "Cell of Shame / Ячейка Позора (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/warpsmith.mjs::useCellOfShame, ::releaseCellDemon (module/hooks.mjs, deleteItem); module/rules/ammo-free.mjs::ammoIsFree (isCellDevice) — Sahara 1-54b9; Haywire — rules/armour-penalty.mjs::powerArmourKilledByHaywire (силовая броня на Ячейке не гаснет) и строка карточки ЭМИ (rules/warpsmith.mjs::haywireImmuneDevices в combat/damage.mjs::_applyHaywire); Феномены — rules/warpsmith.mjs::cellPhenomenonOn в combat/attack.mjs (вместо Клина/Перегрева, рукопашное — на Крит. Провале) → combat/warpsmith.mjs::rollCellPhenomenon (Sahara haywire, 21.11.2026)"
  },
  "ability.empyreanWhip": {
    label: "Эмпирейная Плеть: полное действие, комбинированный тест For.Lore (Daemons)−20 и Command(I)−10 — Сломленные демонические машины в радиусе I м до конца боя управляются напрямую, как Миньоны",
    source: "Empyrean Whip / Эмпирейная Плеть (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/warpsmith.mjs::useEmpyreanWhip (машина — rules/warpsmith.mjs::isDaemonEngine: техника или Трейт Machine), ::clearWhipOnCombatEnd (module/hooks.mjs, deleteCombat), ::performWarpsmithWrite (запись warpsmith, whip) — Sahara 1-54b9"
  },
  "ability.forgeOfOne": {
    label: "Кузница Одного: Очко Бесчестия — собрать известный паттерн техники или оболочку демонической машины (R3 и ниже) из обломков за сутки; запись сборки и карточка. Ремонт в поле без кузницы — без кнопки",
    source: "Forge of One / Кузница Одного (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/warpsmith.mjs::useForgeOfOne (кнопка вкладки БОЙ) — Sahara 1-54b9"
  },
  "ability.runDown": {
    label: "Загнать: свободное действие раз в Ход, Очко Бесчестия — Сломленной машине +30 ко всем Характеристикам и 1 временное Очко Бесчестия до начала следующего Хода Кузнеца; в начале его Хода машина теряет 3d10 Структуры, Беспомощна 1d5 Раундов, демон теряет 1d5 W навсегда",
    source: "Run Down / Загнать (packs-src/talents/Элитные_архетипы)",
    reader: "module/combat/warpsmith.mjs::useRunDown (машина — rules/warpsmith.mjs::isDaemonEngine), ::runDownTurnStart (module/hooks.mjs), ::performWarpsmithWrite (записи runDown, runDownPay) — Sahara 1-54b9"
  },
  "warpforged.regeneration": {
    label: "Регенерация 1 Раны каждые 20−T.b минут (по часам Календаря, пока ранен)",
    source: "Warpforged Plate / Закалённые Варпом Латы",
    reader: "module/combat/warpsmith.mjs::warpforgedRegenClock (CONDITION_CLOCK_HANDLERS), module/rules/warpsmith.mjs::regenPlan"
  },
};

// ── «Инициатива считается по другой характеристике» (wdbc-7zzr) ────────────
// Имя на характеристику, а не одно имя с параметром: у записи Конструктора
// «Возможность» единственное поле — само имя, параметра ей передать нечем.
// Перечислять восемь записей руками значило бы завести второе место правды
// рядом с CHARACTERISTICS — поэтому список строится из него же.
//
// Ловкость пропущена (она и есть умолчание, подменять её собой нечего), Инф —
// не бросковая характеристика и своего бонуса на листе не имеет.
export const INITIATIVE_CHAR_PREFIX = "combat.initiativeChar.";
export const INITIATIVE_CHAR_KEYS = Object.keys(CHARACTERISTICS)
  .filter(key => key !== "ag" && key !== "inf");
for (const key of INITIATIVE_CHAR_KEYS) {
  CAPABILITIES[INITIATIVE_CHAR_PREFIX + key] = {
    label: `Инициатива считается по ${CHARACTERISTICS[key].abbr}.b, а не по Ag.b`,
    source: key === "int" ? "Combat Formation / Боевое Построение (корбук стр. 62)"
          : key === "per" ? "Combat Sense / Чувство Боя (корбук стр. 62)"
          : "нет книжного носителя: ключ заведён про запас, ставится эффектом ГМа (корбук стр. 62 даёт только Int и Per)",
    reader: "module/rules/initiative.mjs initiativeCharKey() — выбирает лучшую из разрешённых"
  };
}

/** Префикс «признак выдаётся не носителю, а ЦЕЛИ поддерживаемой психосилы»
 *  (module/rules/psychic-sustain-target.mjs). За ним идёт обычное имя. */
export const TARGET_CAPABILITY_PREFIX = "target:";

/** Известно ли имя. Неизвестное — почти наверняка опечатка в записи. */
export function isKnownCapability(key) {
  const raw = String(key ?? "");
  // «target:<имя>» — то же имя, только адресованное цели: проверять надо имя,
  // иначе каждое такое имя пришлось бы заводить в реестре вторым экземпляром.
  const name = raw.startsWith(TARGET_CAPABILITY_PREFIX)
    ? raw.slice(TARGET_CAPABILITY_PREFIX.length)
    : raw;
  return Object.hasOwn(CAPABILITIES, name);
}

/** Список для дропдауна в Конструкторе: [ключ, подпись]. */
export const CAPABILITY_OPTIONS = Object.entries(CAPABILITIES)
  .map(([key, def]) => [key, def.label]);
