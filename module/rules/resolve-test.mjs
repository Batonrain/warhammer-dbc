// module/rules/resolve-test.mjs
//
// Единый конвейер теста. Семь фаз (docs/architecture-plan.md, этап 2):
//
//   1. Контекст     — кто бросает, чем, по кому, вид теста
//   2. Сбор правил  — источники плюс хук «dbc.collectRules»
//   3. Отбор        — по `when`, снятие вытесненных
//   4. Диалог       — ситуативные галочки игроку
//   5. Бросок       — единственное место, где встречается 1d100
//   6. Последствия  — урон, крит, состояния
//   7. Карточка     — сообщение в чат
//
// Здесь живут только фазы 1–3: они не знают ни про интерфейс, ни про чат, ни про
// кубик, и потому проверяются тестом без запуска Foundry. Фазы 4 и 6–7 пока
// остаются в листе персонажа, который берёт у конвейера готовый список правил и
// галочек. Фаза 5b (исход уже брошенного d100 против порога — успех/провал и
// степень) вынесена в rules/roll-outcome.mjs и подключена у Характеристики,
// Навыка, Атаки, Страха, Ужаса и Безумия (wdbc-4l9i); сам бросок кубика и выбор
// переброса остаются на месте вызова.

import { gatherRules, selectRules } from "./collect.mjs";
import { isKnownEffectKind } from "./effects.mjs";
import { SKILLS_DEF } from "../constants/skills.mjs";
import { conditionLevelField } from "../constants/conditions.mjs";
import { itemHasName, hitSizeOf } from "./predicates.mjs";
import { WEAPON_PROPERTIES } from "../constants/weapon-properties.mjs";
import { mechFormulaTotalSafe, mechRollData } from "./mech-formula.mjs";
import { psychicPowersActingOn } from "./warp-effect-guard.mjs";

/**
 * Социальный ли навык. Своего перечня здесь нет намеренно: признак уже лежит
 * в таблице навыков (constants/skills.mjs, apt2:"social") — Очарование,
 * Командование, Торговля, Обман, Расспрос, Допрос, Запугивание. Заведи мы
 * второй список, он разошёлся бы с первым при добавлении навыка.
 *
 * Пристальность (scrutiny) помечена «общей» и сюда не входит — так в книге.
 */
export function isSocialSkill(skill) {
  return SKILLS_DEF?.[String(skill ?? "")]?.apt2 === "social";
}

/**
 * Встречные Запугивание/Пытки — тесты Морали по книге (core.json, «Мораль и
 * Потеря Командования», стр. 51). Диалог Навыка на листе не знает заранее,
 * встречным ли будет тест (Вид теста игрок выбирает уже В диалоге, после того
 * как ctx для галочек уже собран) — поэтому область "morale" включается для
 * ЛЮБОГО броска этими двумя навыками, не только фактически встречного: не
 * различить дешевле, чем разойтись с буквой книги в частом (боевом) случае.
 */
export function isMoraleOpposedSkill(skill) {
  return skill === "intimidate" || skill === "interrogate";
}

/** Хук вне Foundry не существует: в тестах конвейер работает без него. */
function callHook(name, ...args) {
  if (typeof Hooks === "undefined") return;
  Hooks.callAll(name, ...args);
}

/**
 * Фаза 1. Контекст броска в одном объекте.
 *
 * Поля `kind`, `skill`, `group`, `specialty`, `char` и флаговые (`suppression`,
 * `single`, `target`) читает матчер ситуативных модификаторов
 * (rules/match-context.mjs), поэтому имена и значения совпадают с тем, что лист
 * собирал раньше: `kind: "skill"` у тестов и навыка, и характеристики.
 *
 * Актор цели лежит в `targetActor`: имя `target` в этом же объекте занято
 * флагом «бросок нацелен».
 */
export function buildTestContext(input = {}) {
  const ctx = { kind: "skill", ...input };
  ctx.actor ??= null;
  return ctx;
}

/**
 * Область атаки: `attack` — любой удар и выстрел, `weapon:melee` и
 * `weapon:ranged` — половина из них, `weapon:<класс>` — конкретный класс оружия
 * (`pistol`, `heavy`, `basic`…).
 *
 * Метательное считается рукопашным, как и в самой атаке
 * ([attack.mjs](../combat/attack.mjs), `isMelee`): расходись эти два места, одно
 * и то же правило действовало бы по-разному в диалоге и в броске.
 */
function attackScopeApplies(scope, ctx) {
  if (scope === "attack") return true;
  if (!scope.startsWith("weapon:")) return false;
  const want = scope.slice("weapon:".length);
  if (want === "melee")  return ctx.isMelee === true;
  if (want === "ranged") return ctx.isMelee === false;
  // Безоружная атака — интегральная (Кулак/Пинок/…, combat/equipped-melee.mjs::
  // isIntegralAttack); ставит attack-dialog.mjs (wdbc-rmrm9, Электродуга).
  if (want === "unarmed") return ctx.unarmed === true;
  // «weapon:name:<Имя>» — только это оружие по имени (любой половине
  // двуязычного, без скобок): «Нартеций в его руках получает…» (Мясник,
  // wdbc-x1nz.2.101). Оружие кладёт в контекст attack-dialog.mjs.
  if (want.startsWith("name:")) return !!ctx.weapon && itemHasName(ctx.weapon, want.slice("name:".length));
  // Рукопашная электропроводящим оружием в электропроводящей броне
  // (Электродуга: «Если он использует электропроводящую броню и оружие, его
  // рукопашные атаки также получают это свойство», wdbc-3hgd0) — признак
  // ставит attack-dialog.mjs (conductiveMeleeOf).
  if (want.toLowerCase() === "conductivemelee") return ctx.isMelee === true && ctx.conductive === true;
  // Высокотехнологичное рукопашное оружие (Светоч Старца Загреуса, пачка Ж): рукопашная
  // оружием в руках — не безоружная/интегральная и не Primitive.
  if (want.toLowerCase() === "hightechmelee") return ctx.isMelee === true && ctx.unarmed !== true && !!ctx.weapon
    && !(ctx.weapon.system?.weaponProps ?? []).some(p => p?.key === "primitive");
  return want === String(ctx.weaponClass ?? "").toLowerCase();
}

/**
 * Область манифестации: `power` — любая психосила, `power:<имя>` — конкретная.
 *
 * Имя сравнивается тем же способом, что имена Талантов и Черт в условиях
 * (`hasTalent`): по любой половине двуязычного имени, со снятой специализацией
 * в скобках. Иначе «Smite / Порицание» и «Порицание» были бы разными силами.
 */
function powerScopeApplies(scope, ctx) {
  if (scope === "power") return true;
  if (!scope.startsWith("power:")) return false;
  return itemHasName(ctx.power, scope.slice("power:".length));
}

/**
 * Область действия эффекта: `target` записывается с двоеточием
 * (`skill:medicae`, `char:wp`, `weapon:melee`, `initiative`), `all` или пустой —
 * «в любом тесте».
 *
 * Тест навыка и тест характеристики различаются наличием `ctx.skill`: у теста
 * характеристики его нет. Поэтому `char:int` не подхватывается броском навыка на
 * Интеллекте. Модификатор «к тестам характеристики» пишется `basedon:int` — он
 * доходит и до навыков на ней (правило Сергея 08.12.2026); голый `char:` остался
 * для ключей теста (обучение, мастерская) и редких «только сама характеристика».
 *
 * По той же причине атака отбирается отдельной веткой и не подхватывает
 * `char:ws`: «+10 к тестам Оружейного Мастерства» и «+10 ко всем ударам» — два
 * разных правила книги, и различает их область.
 *
 * Манифестация — третья такая ветка: психотест идёт по Воле, а у Прорицания по
 * Псинауке, но «+10 к тестам Воли» и «+10 к манифестациям» — снова два разных
 * правила книги.
 *
 * Суффикс `:recipient` (wdbc-uez7 — делегированный тест) — правило с
 * Предмета/Таланта ПОЛУЧАТЕЛЯ чужого теста (пациент при Лечении, а не сам
 * медик): «Высокий болевой порог» пациента должно влиять на Медицину ДОКТОРА
 * над ним, а не на собственные броски пациента. Требует `ctx.asRecipient`
 * — вызывающий код собирает правила С САМОГО получателя (`resolveTest({
 * actor: patient, ..., asRecipient: true })`) отдельным проходом от обычных
 * правил бросающего. Без суффикса эффект остаётся «про свои тесты» и в
 * режиме получателя не подмешивается — иначе Талант «+10 Медицина» самого
 * пациента (для ЕГО собственных бросков) тайно засчитался бы доктору только
 * потому, что оба читают один и тот же `ctx.skill`.
 */
// Экспорт — для общего триггера «N+ Провала» (rules/fail-degree-triggers.mjs,
// wdbc-1rno.22): та же нотация областей, что у эффектов правил, а не своя
// вторая — одна область обязана значить одно и то же везде.
export function effectAppliesTo(target, ctx) {
  // Список областей (wdbc-x1nz.2.89, Ослеплён: «−30 на WS и тесты, что
  // требуют зрения») — эффект срабатывает ОДИН раз, если подходит хоть одна.
  // Нужен там, где книга одним штрафом накрывает пересекающиеся области:
  // Внимательность Ослеплённого бывает и на WS (Распознать Стойку,
  // combat/recognize-stance.mjs) — два отдельных эффекта «basedon:ws» и
  // «skill:awareness» сложились бы в −60.
  if (Array.isArray(target)) return target.some(t => effectAppliesTo(t, ctx));
  const scope = String(target ?? "all").trim().toLowerCase();

  if (scope.endsWith(":recipient")) {
    if (!ctx.asRecipient) return false;
    return effectAppliesTo(scope.slice(0, -":recipient".length), { ...ctx, asRecipient: false });
  }
  if (ctx.asRecipient) return false;

  // Инициатива — бросок, не тест: «на все тесты» её не трогает (QA core-4, Потрошитель).
  if (scope === "all" || scope === "") return ctx.kind !== "initiative";
  if (scope === "initiative") return ctx.kind === "initiative";
  // Нестабильность — свой вид теста, а не тест Воли: демон бросает его по W, но
  // «+10 к тестам Воли» и «+Inf на Нестабильность» — разные правила книги.
  if (scope === "instability") return ctx.kind === "instability";
  // Тесты Морали (core.json, «Мораль и Потеря Командования», стр. 51): Страх,
  // выход из Шока, Паника от Горения, Подавление, встречные Запугивание/Пытки.
  // Разные тесты идут разными путями (навык, характеристика, вообще без
  // диалога) — общего ctx.kind/ctx.skill на них нет, поэтому вызывающий код
  // сам проставляет ctx.morale=true там, где RAW называет тест тестом Морали.
  if (scope === "morale") return ctx.morale === true;
  // Только тест на Подавление (стр. 33: «тест на W+0 и тест Морали») — Стальные
  // Нервы (Sahara 3-scope): «может перебрасывать тесты на Подавление», а не
  // Страх/Шок/Панику, которые «morale» тоже ловит. Флаг ставит
  // rules/morale-test.mjs по opts.suppression из combat/suppression.mjs. Имя
  // НЕ «suppression»: ctx.suppression в rules/match-context.mjs — «Подавление
  // Травм и Расстройств» (Мир-сад/Мир удовольствий), другая механика.
  if (scope === "suppression") return ctx.suppressionTest === true;
  // Только тест Страха (combat/fear.mjs ставит ctx.fearTest) — не Запугивание, Пытки и Подавление, которые
  // «morale» тоже ловит: Пьянящий Рёв Шумового Десантника (Sahara 1-54b9) называет «тесты Страха» отдельно.
  if (scope === "fear") return ctx.fearTest === true;
  // Встречный тест демона против Экзорцизма/Чистой Демонологии (Локус Цепей,
  // wdbc-smc, daemon-sheet.mjs::_rollVsExorcism) — узкий вид теста, а не любой
  // "opposed": книга даёт бонус именно этому конкретному тесту, не всем
  // встречным тестам подряд.
  if (scope === "vsexorcism") return ctx.kind === "vsExorcism";
  // Приёмы-Состязания (Повалить, Финт, Давление, Напролом, Обезоружить, действия Борьбы): окно combat/techniques.mjs
  // ставит ctx.contest. Аватар Резни: «−20 на все атаки и манёвры, направленные на Берсерка».
  if (scope === "contest") return ctx.contest === true;
  if (scope === "social") return isSocialSkill(ctx.skill);
  // Тест Избегания — Уклонение или Парирование (стр. 12), откуда бы его ни
  // бросили: с листа (ctx.skill) или кнопкой защиты на карточке атаки
  // (rules/defence-reroll.mjs ставит и skill, и ctx.evasion). Книга пишет
  // «перебрасывать проваленные тесты на избегание атаки» (Соларит) одним
  // словом на оба Навыка — две записи skill:dodge + skill:parry задвоили бы
  // один переброс в окне.
  if (scope === "evasion") return ctx.evasion === true || ctx.skill === "dodge" || ctx.skill === "parry";
  // Реквизиция — тест «достать снаряжение» (apps/requisition.mjs): идёт по Inf
  // (или по F у Сети Контактов), поэтому свой ctx-флаг, а не «char:inf» — тот
  // подхватил бы любой тест Влияния. Бонус Чрезмерного Богатства «на получение
  // снаряжения» не должен срабатывать на обычном броске Inf.
  if (scope === "requisition") return ctx.requisition === true;
  // Любой тест НАВЫКА (обычного или группового), но не Характеристики — тест
  // характеристики не несёт ни ctx.skill, ни ctx.group (см. коммент выше).
  // Пока единственный потребитель — Зависимость (rules/addiction.mjs).
  if (scope === "anyskill") return !!(ctx.skill || ctx.group);
  // Карабканье (wdbc-egll) — свой ctx-флаг, не через ctx.skill: тест
  // Карабканья идёт по тому же Athletics(S), что и тесты Борьбы
  // (module/combat/grapple.mjs), и «skill:athletics» подхватил бы оба —
  // разные правила книги под одинаковым навыком.
  if (scope === "climbing") return ctx.climbing === true;
  // Тест Трудного Ландшафта (combat/movement-terrain.mjs) — свой ctx-флаг по
  // той же причине: сам тест идёт по Ловкости, и «char:ag» подхватил бы любой
  // тест Ловкости (Barefoot / Босоногий Ратлинга).
  if (scope === "terrain") return ctx.terrain === true;
  // Импланты Механикум: «тесты работы с Ноосферой» (Ноосферное Подключение,
  // ctx.noosphere — Ноосферное Сканирование и Инфограждение вкладки ТЕХ) и
  // «тесты зарядки» Катушки Потенции (Электу-Индукторы, ctx.coilCharge —
  // кнопка зарядки у Катушки). Оба — Tech-Use, поэтому свой флаг, а не навык.
  if (scope === "noosphere") return ctx.noosphere === true;
  // Только Ноосферное Сканирование (не Инфограждение): Преимущество Инфо Бдения (rules/noosphere-scan.mjs).
  if (scope === "nooscan") return ctx.nooscan === true;
  if (scope === "coilcharge") return ctx.coilCharge === true;
  // Тест сопротивления яду (wdbc-1rno.1, Пророк Гэллерпокса): единственный
  // реальный «тест против яда» в системе — сопротивление свойству оружия
  // Toxic (module/hooks.mjs::_applyWeaponPropEffect, condition==="poisoned").
  // Болезнь — отдельный scope "disease" ниже, не этот.
  if (scope === "poison") return ctx.poisonTest === true;
  // Яд съеден или выпит, а не попал в рану: препарат «в еде» (sheets/tabs/drugs.mjs) и алкоголь (combat/alcohol.mjs) — Преомнор.
  if (scope === "poisoningested") return ctx.poisonIngested === true;
  // Тест заражения болезнью (combat/disease-infection.mjs, wdbc-dbveg):
  // T±N из векторов болезни. Свой флаг, а не «char:t»: тот ловил бы любой тест
  // Стойкости (жару, радиацию, яд). Преимущество Крепкого как Камень и
  // Живучести Сплайса — rules/squat-traits.mjs::diseaseResistReroll.
  if (scope === "disease") return ctx.diseaseTest === true;
  // Тест против опасностей среды (Немезис: «температура, вакуум,
  // радиация, необычная гравитация»): Жара/Холод, вакуум, радиация — их флаги.
  if (scope === "hazard") return ctx.heatTest === true || ctx.coldTest === true || ctx.vacuumTest === true
    || ctx.radiationTest === true || ctx.gravityTest === true;
  // Верховой тест (rules/mount.mjs::mountTestContext): управление скакуном или
  // байком, манёвры верхом — Ухо Лимана Воинов Богомолов.
  if (scope === "mount") return ctx.mountTest === true;
  // Тест вакуума (combat/vacuum.mjs, trade-voidfarer-10-wdbc-dbveg): T+0 в
  // начале Хода без пустотной брони. Преимущество Сквата —
  // squat-traits.mjs::vacuumResistReroll.
  if (scope === "vacuum") return ctx.vacuumTest === true;
  // Жара и Холод окружения по отдельности (combat/temperature-hazard.mjs ставит
  // heatTest/coldTest): Внутренняя Батарея — «+10 против жара, −10 против холода».
  if (scope === "heat") return ctx.heatTest === true;
  if (scope === "cold") return ctx.coldTest === true;
  // Тест T Регенерации (combat/rubric-sorcerer.mjs::rollRegeneration ставит
  // ctx.regeneration): Благословенная Автосимулякра Good/Best.Q — +20.
  if (scope === "regeneration") return ctx.regeneration === true;
  // Наследие Крови, Оружие Наследия (wdbc-1rno.35, стр. 427, wdbc-1rno.46):
  // «+10 на встречные тесты против психосил/выжигания души» — общий тег
  // «это тест против опасной психической угрозы», протащенный явно через
  // делегированные тесты Сопротивления (psy-resist-request-btn, Soul Burn).
  if (scope === "psychicthreat") return ctx.psychicThreat === true;
  // «Против психосил» в узком смысле (Бастион Железной Воли, Sahara 3-defiance):
  // тест Сопротивления психосиле, но НЕ Выжигание Души — у того тот же общий
  // тег psychicThreat, а книга перечисляет «психосилы» и «выжигание души» через
  // запятую (Солипсизм). Выжигание Души ставит ctx.soulBurn (hooks.mjs::_executeSoulBurn).
  if (scope === "psychicpower") return ctx.psychicThreat === true && ctx.soulBurn !== true;
  // «Влияющие на разум» (Непреклонный, решение владельца 25.10.2026, вариант Б):
  // книга не размечает психосилы на «влияющие на разум» и прочие, поэтому
  // считаем таким всякое Сопротивление психосиле, где сопротивляются Волей
  // (resistChar = wp, ctx.char). Шире буквы книги — решение стола, не ошибка.
  if (scope === "psychicmind") {
    return ctx.psychicThreat === true && String(ctx.char ?? "").toLowerCase() === "wp";
  }
  // Солипсизм: «встречные тесты против психосил (кроме непрямых), одержимости
  // или выжигания души» — психическая угроза, но не Непрямая сила
  // (ctx.psychicIndirect ставит hooks.mjs для делегированного теста).
  if (scope === "psychicdirect") return ctx.psychicThreat === true && ctx.psychicIndirect !== true;
  // Встречный тест жертвы против Атаки Одержимостью (apps/possession-attack.mjs ставит ctx.possession).
  if (scope === "possession") return ctx.possession === true;
  // Засекание/распознание психосилы (Ведьмоискатель): ctx.psychicDetect ставит
  // окно броска Awareness / Forbidden Lore (Psykers) по галочке игрока —
  // система не знает, зачем бросают навык (sheets/actor-sheet.mjs).
  if (scope === "psychicdetect") return ctx.psychicDetect === true;
  // Сопротивление допросу (Ортопрокси): встречный тест Воли жертвы в диалоге
  // пытки/допроса (apps/torture.mjs ставит ctx.interrogation).
  if (scope === "interrogation") return ctx.interrogation === true;
  // Тест Ментальной Травмы (combat/fear.mjs::_executeTraumaRoll ставит ctx.mentalTrauma):
  // «против ментальных расстройств/травм» — Каталептический Узел Уничтожителей.
  if (scope === "mentaltrauma") return ctx.mentalTrauma === true;
  // Сопротивление Обезоруживанию (combat/opposed-contest.mjs ставит ctx.disarmResist):
  // Вирус Облитератора — «+20 на все тесты на то, чтобы удержать оружие в руках».
  if (scope === "disarmresist") return ctx.disarmResist === true;
  // Тест ритуала (apps/ritual-cast.mjs ставит ctx.ritual): «Храм Ужаса» Братства Ночи.
  if (scope === "ritual") return ctx.ritual === true;
  // «basedon:<хар-ка>» (wdbc-x1nz.2.89/.97/.92) — ЛЮБОЙ тест навыка или
  // характеристики на этой Характеристике: «−20 на броски WS» у Поваленного
  // (Парирование — навык от WS), «−5 на все тесты T» у Обескровленного. Не
  // то же, что `char:ws` (только голый тест характеристики, см. выше) и не
  // подхватывает атаку/манифестацию: у тех свои области, и «ко всем ударам»
  // книга пишет отдельно — окно атаки считает Ослеплён/Повален своими
  // строками (sheets/attack/mods.mjs), и задвоиться они не должны.
  if (scope.startsWith("basedon:")) {
    if (ctx.kind === "attack" || ctx.kind === "power") return false;
    return String(ctx.char ?? "").toLowerCase() === scope.slice("basedon:".length);
  }
  if (ctx.kind === "attack") return attackScopeApplies(scope, ctx);
  if (ctx.kind === "power")  return powerScopeApplies(scope, ctx);
  if (ctx.skill) return scope === `skill:${String(ctx.skill).toLowerCase()}`;
  // Групповой навык (Навигация/Ремесло/…) несёт ключ в ctx.group, не ctx.skill
  // (см. onSkillRoll, actor-sheet.mjs) — «skill:navigation» обязано ловить его
  // так же, как обычный навык: одно и то же правило книги («+10 Navigation
  // (Surface)», Cartograph) не должно молчать только потому, что навык
  // групповой. Специализация (ctx.specialty) в отборе не участвует — запись
  // не умеет её сузить, тот же компромисс, что у остальных ситуативных
  // модификаторов этой области.
  if (ctx.group)  return scope === `skill:${String(ctx.group).toLowerCase()}`;
  if (ctx.char)  return scope === `char:${String(ctx.char).toLowerCase()}`;
  return false;
}

/**
 * Значение эффекта. Обычно это число в `value`, но у правил, зависящих от того,
 * по кому бьют, числа в данных быть не может: «Проворный» даёт атакующему минус
 * Бонус Ловкости ЦЕЛИ, а он у каждой цели свой. Такие правила пишут `valueFrom`,
 * и значение считается на каждый бросок.
 *
 * Источники: `targetCharBonus`/`selfCharBonus` (бонус характеристики цели или
 * самого бросающего), `masterCharBonus` (бонус характеристики ХОЗЯИНА
 * бросающего — wdbc-1rno шаг F: Инфернальный Оруженосец «считает Завесу на
 * Cor.b ПЕРСОНАЖА тоньше» — Черта висит на демоне, число берётся с листа его
 * Хозяина; ctx.masterActor резолвит вызывающий код ДО этого конвейера, тут
 * никаких fromUuid — тот же приём, что и targetActor), `targetTraitRating`
 * (сумма Рейтинга X одноимённых Черт цели — «Проворный» даёт атакующим флэт
 * −X по книге, стр. «Nimble (X) / Проворный»: не Бонус характеристики, а
 * именно число в скобках у названия Черты; несколько источников одной Черты
 * складываются тем же способом, что и показ на листе, merge-abilities.mjs) и
 * `targetSize`/`selfSize` (Размер цели или бросающего — стр. 30, таблица
 * Размера дают +10/−10 за каждую ступень). Неизвестный источник не
 * превращается молча в ноль, а жалуется: правило, тихо давшее «+0», ищется
 * днями.
 *
 * `formula` (wdbc-1rno, modValueMode:"formula" у kind:"testMod") — та же
 * mech-formula.mjs нотация, что у полей «Значение»/«Рейтинг» Конструктора
 * («ceil(cor/2)» — Black Eyes: «+½Cor(окр.▲) на тесты зрения»), но считается
 * заново на КАЖДЫЙ бросок от ctx.actor — testMod живой запрос, а не разовая
 * выдача (в отличие от kind:"trait"/"characteristic", где формула застывает
 * числом один раз при получении предмета). Safe-вариант — недопустимая
 * формула тут не должна ронять бросок, тот же принцип, что и у остального
 * конвейера теста.
 *
 * @returns {?number} null, если источник значения не распознан
 */
function effectValue(effect, ctx, ruleId) {
  const v = rawEffectValue(effect, ctx, ruleId);
  // «Половина штрафа» Смягчения при значении из источника (rules/item-rules.mjs::
  // halvedEffects) — округление к нулю, как у числового value там же.
  if (effect.halved && v != null) return Math.trunc(v / 2) || 0;
  return v;
}

/**
 * Источники значения, которым нужен мир Foundry (сцена, Завеса): регистрирует
 * модуль, загружаемый в игре, — сам реестр правил их не импортирует (AGENTS.md,
 * wdbc-795h). `valueFrom: { source: "<ключ>", multiplier }`; функция (ctx) → число
 * или null (не показывать). Незарегистрированный ключ — null, без строки.
 */
export const valueSources = new Map();
export function registerValueSource(key, fn) { valueSources.set(key, fn); }

function rawEffectValue(effect, ctx, ruleId) {
  if (effect.formula != null) return mechFormulaTotalSafe(effect.formula, mechRollData(ctx?.actor));
  if (!effect.valueFrom) return Number(effect.value) || 0;
  if (effect.valueFrom.source) {
    const fn = valueSources.get(effect.valueFrom.source);
    const raw = fn ? fn(ctx) : null;
    return raw == null ? null : (Number(raw) * (Number(effect.valueFrom.multiplier) || 1) || null);
  }

  const { targetCharBonus, selfCharBonus, masterCharBonus, targetTraitRating, targetSize, selfSize,
          selfConditionLevel, targetFieldPsyMod, selfPsychicPowersActing, multiplier = 1 } = effect.valueFrom;
  // Эфирный Кокон (wdbc-nzzgn): число психосил, действующих на самого бросающего.
  if (selfPsychicPowersActing) return psychicPowersActingOn(ctx?.actor) * multiplier || 0;
  // Уровень своего Состояния со счётчиком (wdbc-x1nz.2.92, «Раны и Урон»,
  // «Статусы»: «За каждый уровень Обескровливания … –5 на все тесты T»).
  // Поле счётчика — из реестра Состояний (conditionLevelField), тот же ключ,
  // что пишут condition-ticks.mjs и лист. Состояние без счётчика — жалоба,
  // а не тихий ноль (как у неизвестного источника ниже).
  if (selfConditionLevel) {
    const field = conditionLevelField(selfConditionLevel);
    if (!field) {
      console.error(`Warhammer DBC | правило «${ruleId ?? "без id"}»: у Состояния «${selfConditionLevel}» нет счётчика уровня`);
      return null;
    }
    const level = Number(ctx?.actor?.system?.conditions?.[field]) || 0;
    return level * multiplier || 0;
  }
  // Своя характеристика: «+Inf герольда на тесты Нестабильности» (Локус Цепей).
  // Числа в данных быть не может — Бесчестие у каждого своё.
  // "pr" — не характеристика: Психосилы/Техночудеса скалируются собственным
  // текущим Пси-Рейтингом кастера (актора.system.psyker.currentRating, уже
  // уменьшенным поддерживаемыми силами), не бонусом characteristics[x].bonus
  // (wdbc-jw81 — «+PR»/«+2×PR» встречается почти в каждой записи пака).
  if (selfCharBonus === "pr") {
    const pr = Number(ctx?.actor?.system?.psyker?.currentRating) || 0;
    return pr * multiplier || 0;
  }
  // "cor" — тоже не Характеристика: Порча (system.corruptionBonus, wdbc-1rno)
  // не входит в characteristics{}. Книга почти всегда даёт «½Cor.b (окр.▲)»
  // (Enchanting Voice, Black Eyes и др.) — не то же самое, что multiplier у
  // остальных источников (там всегда целые множители вроде ×2), поэтому
  // здесь multiplier может быть дробным и результат ВСЕГДА округляется вверх
  // (Math.ceil), как требует книга; multiplier=1 (по умолчанию) не меняет
  // округление благодаря Math.ceil на целом числе.
  if (selfCharBonus === "cor") {
    const cb = Number(ctx?.actor?.system?.corruptionBonus) || 0;
    return Math.ceil(cb * multiplier) || 0;
  }
  if (selfCharBonus) {
    const bonus = ctx?.actor?.system?.characteristics?.[selfCharBonus]?.bonus ?? 0;
    return bonus * multiplier || 0;
  }
  if (targetCharBonus) {
    const bonus = ctx?.targetActor?.system?.characteristics?.[targetCharBonus]?.bonus ?? 0;
    // «|| 0» убирает минус ноль: без цели галочка иначе подписывалась бы «−0».
    return bonus * multiplier || 0;
  }
  // masterCharBonus — та же тройка "pr"/"cor"/характеристика, что у
  // selfCharBonus выше, только с ctx.masterActor вместо ctx.actor. Нет
  // Хозяина (masterActor не резолвлен вызывающим кодом) — бонус 0, а не
  // ошибка: демон без Хозяина просто не получает эту прибавку, как и книга
  // не даёт её никому, кроме связанного демона-Оруженосца.
  if (masterCharBonus === "pr") {
    const pr = Number(ctx?.masterActor?.system?.psyker?.currentRating) || 0;
    return pr * multiplier || 0;
  }
  if (masterCharBonus === "cor") {
    const cb = Number(ctx?.masterActor?.system?.corruptionBonus) || 0;
    return Math.ceil(cb * multiplier) || 0;
  }
  if (masterCharBonus) {
    const bonus = ctx?.masterActor?.system?.characteristics?.[masterCharBonus]?.bonus ?? 0;
    return bonus * multiplier || 0;
  }
  if (selfSize)   return hitSizeOf(ctx?.actor) * multiplier || 0;
  if (targetSize) return hitSizeOf(ctx?.targetActor) * multiplier || 0;
  if (targetTraitRating) return traitRatingSum(ctx?.targetActor, targetTraitRating) * multiplier || 0;
  // Подавляющее поле друкхарийской брони цели (wdbc-j8cn): число уже со
  // знаком (−10/−20), посчитано расчётом брони цели.
  if (targetFieldPsyMod) return (Number(ctx?.targetActor?.system?.fieldPsyMod) || 0) * multiplier || 0;

  console.error(`Warhammer DBC | правило «${ruleId ?? "без id"}»: неизвестный источник значения ${JSON.stringify(effect.valueFrom)}`);
  return null;
}

/**
 * Сумма Рейтинга X одноимённых Черт актора («Nimble (10)» + «Nimble (10)» от
 * другого источника → 20 — тот же принцип сложения, что у показа строки на
 * листе, merge-abilities.mjs). Черта без галочки «Имеет рейтинг» в сумму не
 * идёт: у неё X попросту не задан книгой (не эта форма трейта).
 *
 * Друкхарийская активная броня (Рассеивающее поле генератора,
 * constants/drukhari-armor-fields.mjs) не прибавляет к этой сумме, а ПОДНИМАЕТ
 * её до фиксированного числа — книга пишет «Трейт Nimble растёт до 20/30», не
 * «+20/+30». Поэтому здесь максимум с уже посчитанным входом
 * `system.fieldNimble` (rules/character/armour.mjs), а не сложение. Читается
 * только для самой Черты Nimble — у других имён такого поля не бывает, wdbc-b079.
 */
function traitRatingSum(actor, name) {
  const items = [...(actor?.items ?? [])];
  const sum = items.reduce((total, i) => {
    if (i?.type !== "trait" || !itemHasName(i, name)) return total;
    return i?.system?.hasRating ? total + (Number(i.system.rating) || 0) : total;
  }, 0);
  if (String(name ?? "").trim().toLowerCase() === "nimble") {
    const field = Number(actor?.system?.fieldNimble) || 0;
    return Math.max(sum, field);
  }
  return sum;
}

/**
 * Галочки для диалога броска. Формат тот же, что у Особенностей Происхождения и
 * предметных `rollMods`: { value, label, halvePenalty } — лист складывает их
 * одинаково, не зная, откуда галочка пришла.
 *
 * Отбор по `when` уже прошёл на фазе 3, поэтому `when` в галочке нет: правило,
 * не подходящее актору, сюда не доходит. Остаётся `ruleId` — по нему видно,
 * какое правило дало модификатор.
 *
 * Модификатор не применяется молча: игрок сам решает, уместен ли он здесь, — так
 * же, как с Особенностями.
 *
 * Исключение — `auto: true` у эффекта (wdbc-n17t, ситуативные штрафы состояния
 * тела и снаряжения: Усталость, Марш, снятый шлем, выключенная броня, Перевес).
 * Спрашивать про них игрока не за что: это не выбор «уместен ли здесь бонус
 * Черты», а состояние его тела, действующее всегда. Такие едут ОТДЕЛЬНЫМ
 * списком (`autoMods` у resolveTest), а не подмешиваются к галочкам:
 *
 *  - галочки складываются в «Модификатор» диалога и попадают под
 *    «ополовинить штраф», а ситуативные штрафы прибавлялись к Порогу ПОСЛЕ
 *    ополовинивания — смешай их, и число за столом поменялось бы;
 *  - все нынешние читатели `.mods` (диалог атаки, Карабканье, Инфогвардия)
 *    продолжают видеть ровно то же, что видели, и ничего не задваивают.
 *
 * @param {{auto?: boolean}} [opts] — какую половину списка вернуть.
 */
export function rollModsFromRules(rules, ctx = {}, { auto = false } = {}) {
  const mods = [];
  // Качество снаряжения (стр. 165) — одна строка на предмет, а не на каждую его запись.
  const qualityDone = new Set();
  for (const rule of rules ?? []) {
    for (const effect of rule?.effects ?? []) {
      if (!isKnownEffectKind(effect?.kind)) {
        console.error(`Warhammer DBC | правило «${rule?.id ?? "без id"}»: неизвестный вид эффекта «${effect?.kind}»`);
        continue;
      }
      if (!effectAppliesTo(effect.target, ctx)) continue;
      if (!!effect.auto !== auto) continue;

      const label = effect.label ?? rule.label ?? rule.id;
      if (effect.kind === "rollBonus") {
        const value = effectValue(effect, ctx, rule.id);
        // askOnly — модификатор только для галочки в диалоге: без диалога
        // (rules/roll-mods.mjs::collectTestMods) его не складывают.
        // setChar — галочка переключает «Бросок с:» на эту Характеристику
        // (Аналитический Взгляд: I вместо P), диалог навыка читает data-set-char.
        if (value !== null) {
          mods.push({ ruleId: rule.id, label, value, halvePenalty: false, ...(effect.askOnly ? { askOnly: true } : {}), ...(effect.setChar ? { setChar: effect.setChar } : {}),
            // preChecked — галочка отмечена заранее (Мемовирус: «узнать новое тут нельзя»).
            ...(effect.preChecked ? { preChecked: true } : {}) });
          // Предмет дал бонус этому тесту — тест «с этим снаряжением»: рядом
          // строка Качества. В галочках она отмечена заранее, в авто — сама.
          const q = rule.qualityMod;
          if (q && !qualityDone.has(q.itemId)) {
            qualityDone.add(q.itemId);
            mods.push({ ruleId: `quality.${q.itemId}`, label: `${q.label}: ${q.itemName}`, value: q.value,
              halvePenalty: false, ...(auto ? {} : { preChecked: true }) });
          }
        }
        continue;
      }
      // Автоуспех по условию (19.11.2026): галочка без числа; что она отмечена,
      // бросок узнаёт по ruleId (checkedRuleIds в sheets/actor-sheet.mjs) и
      // передаёт исходу теста autoSuccess (rules/kind-outcome.mjs).
      if (effect.kind === "autoSuccess") {
        mods.push({ ruleId: rule.id, label, value: 0, halvePenalty: false, autoSuccess: true });
        continue;
      }
      // Автопровал по условию (06.12.2026, Громыхающий Гигант: Stealth «для
      // бесшумного передвижения», а не любой Stealth) — та же галочка; без ask
      // автопровал безусловный и идёт мимо окна (autoFailFromRules).
      if (effect.kind === "autoFail") {
        if (effect.ask) mods.push({ ruleId: rule.id, label, value: 0, halvePenalty: false, autoFail: true });
        continue;
      }
      // Множитель Успехов (20.11.2026, Кортекс Малагры): тоже галочка без
      // числа к Порогу; отмеченные множители лист передаёт исходу теста
      // (rules/kind-outcome.mjs, successMul) — тот умножает Успехи до
      // сравнения встречного теста.
      if (effect.kind === "successMul") {
        mods.push({ ruleId: rule.id, label, value: 0, halvePenalty: false, successMul: Math.max(1, Number(effect.value) || 1) });
        continue;
      }
      // Надбавка Успехов (29.11.2026, «Тактика Террора»: «+2 Успеха на любые
      // успешные тесты для создания ужасающей обстановки») — галочка без числа
      // к Порогу; отмеченную лист передаёт исходу теста (successAdd).
      if (effect.kind === "successAdd") {
        // Только окна, чей исход читает надбавку (тест Навыка/Характеристики): в окне атаки,
        // психосилы и ритуала галочка ничего бы не сделала (ревью).
        if (ctx?.kind === "attack" || ctx?.kind === "power" || ctx?.ritual) continue;
        mods.push({ ruleId: rule.id, label, value: 0, halvePenalty: false, successAdd: Math.max(0, Number(effect.value) || 0),
          ...(effect.markFlag ? { markFlag: String(effect.markFlag) } : {}) });
        continue;
      }
      // Диалог умеет только ополовинить штраф — другого множителя в нём нет.
      // Правило с иным factor не применяем молча, а жалуемся: тихо потерянный
      // множитель ищется днями.
      if (effect.kind === "penaltyMul") {
        if (Number(effect.factor) !== 0.5) {
          console.error(`Warhammer DBC | правило «${rule?.id ?? "без id"}»: множитель штрафа ${effect.factor} диалог броска не умеет, только 0.5`);
          continue;
        }
        mods.push({ ruleId: rule.id, label, value: 0, halvePenalty: true });
      }
      // Остальные виды эффектов на бросок не влияют: они про урон, броню и
      // производные поля, и подключаются вместе с фазами 5–6. Переброс
      // (`rollMode`) — не модификатор: его не с чем складывать, он меняет сам
      // бросок, и потому едет отдельным списком (rerollsFromRules ниже).
    }
  }
  return mods;
}

/** Режимы переброса, которые понимает бросок. Умолчание — «лучший из двух». */
// "reverse" — «обратить бросок» (поменять местами десятки и единицы d100,
// Ветеран Долгой Войны): один бросок, второго кубика нет.
// "rerollSuccess"/"rerollFail" — обязательный переброс успешного/проваленного
// броска, остаётся новый (Расчленитель): rules/reroll-pick.mjs.
const REROLL_MODES = new Set(["keepBest", "keepWorst", "reverse", "rerollSuccess", "rerollFail"]);

/**
 * Перебросы, доступные на ЭТОМ броске. Книга даёт их россыпью — «раз в Раунд
 * перебросить любой тест A» (Локус Грации), «перебросить любой тест атаки»
 * (Локус Буйства), «перебрасывать все тесты на щиты» (Локус Преломления) — и
 * все они одной формы: бросить несколько раз и оставить лучший.
 *
 * Отдельно от `rollModsFromRules` по существу дела, а не для порядка: галочки
 * там складываются в одно число, а переброс складывать не с чем. Диалог
 * показывает их своей строкой, и игрок решает, тратить ли переброс здесь.
 *
 * Область отбирается тем же `effectAppliesTo`, что и у модификаторов: «+10 к
 * тестам Ловкости» и «переброс теста Ловкости» обязаны срабатывать на одних и
 * тех же бросках, иначе одно и то же слово книги значило бы разное.
 */
export function rerollsFromRules(rules, ctx = {}) {
  const out = [];
  for (const rule of rules ?? []) {
    for (const effect of rule?.effects ?? []) {
      if (effect?.kind !== "rollMode") continue;
      if (!effectAppliesTo(effect.target, ctx)) continue;

      const mode = effect.mode ?? "keepBest";
      if (!REROLL_MODES.has(mode)) {
        console.error(`Warhammer DBC | правило «${rule?.id ?? "без id"}»: неизвестный режим переброса «${mode}»`);
        continue;
      }
      // Один бросок — не переброс. Молча превратить это в «лучший из одного»
      // значило бы показать игроку кнопку, которая ничего не делает.
      const rolls = mode === "reverse" ? 1 : effect.rolls == null ? 2 : Number(effect.rolls);
      if (mode !== "reverse" && (!Number.isFinite(rolls) || rolls < 2)) {
        console.error(`Warhammer DBC | правило «${rule?.id ?? "без id"}»: перебросу нужно не меньше двух бросков, задано ${effect.rolls}`);
        continue;
      }
      // who — чей это бросок. Три значения, и все три нужны разным потребителям:
      //   "self"     — свой добровольный переброс, диалог предлагает галочкой;
      //   "target"   — навязан ЦЕЛИ, уезжает на кнопки защиты в карточке атаки;
      //   "opponent" — навязан МНЕ противником (Уравнитель, Дар Нургла),
      //                применяется без спроса в sheets/attack/dialog.mjs.
      // Схлопывать "opponent" в "self" нельзя: тогда наказание попадает в
      // список добровольных перебросов наказуемого, снятым по умолчанию.
      //   "forced"   — обязан перебросить сам носитель («должен перебрасывать»,
      //                Расчленитель): применяется без спроса, как "opponent",
      //                но без условия встречного теста.
      const who = ["target", "opponent", "forced"].includes(effect.who) ? effect.who : "self";
      // target — область, как записана: бросок без диалога (Трудный Ландшафт,
      // combat/movement-terrain.mjs) берёт переброс сам и обязан брать только
      // СВОЙ, а не любой, чья область подошла по Ловкости или «all».
      out.push({ ruleId: rule.id, label: effect.label ?? rule.label ?? rule.id, mode, rolls, who, target: effect.target,
        // limit — ключ ограничителя «раз в Раунд» (rules/roll-mods.mjs::rerollLimiters), пусто — без ограничения.
        ...(effect.limit ? { limit: effect.limit } : {}) });
    }
  }
  return out;
}

/**
 * Расширение диапазона Критического Успеха/Провала (стр. 25) от эффектов
 * `critRangeMod`. В отличие от `rollModsFromRules` это не галочки для игрока —
 * диапазон не выбирают, он просто шире, пока действует правило, — поэтому сразу
 * сумма по стороне, а не список.
 *
 * @returns {{successExtra:number, failExtra:number}}
 */
export function critModsFromRules(rules, ctx = {}) {
  let successExtra = 0, failExtra = 0;
  for (const rule of rules ?? []) {
    for (const effect of rule?.effects ?? []) {
      if (effect?.kind !== "critRangeMod") continue;
      if (!effectAppliesTo(effect.target, ctx)) continue;
      const value = Number(effect.value) || 0;
      const side = effect.side ?? "both";
      if (side === "success" || side === "both") successExtra += value;
      if (side === "failure" || side === "both") failExtra += value;
    }
  }
  return { successExtra, failExtra };
}

/**
 * Особые Свойства Оружия, которые эта атака получает не от самого оружия, а от
 * правила (wdbc-w8z4): цель помечена, у актора есть Дар/Талант, и т.п. — то же
 * cross-actor чтение флага цели через `ctx.targetActor`, что уже делает
 * `rollBonus` (Проворный/Avatar of Slaughter/Hex-Marked Prey), только вместо
 * числа к порогу добавляется запись `{key, rating, rating2}` для движка сборки
 * wProps (combat/weapon-properties.mjs::resolveWeaponPropsList/aggregateAuto).
 *
 * В отличие от `rollBonus` эффект не превращается в галочку диалога: Особое
 * Свойство — это факт об атаке при выполненном условии, а не число, которое
 * может задвоиться с чем-то ещё (тот же принцип, что у `critRangeMod` — «не
 * выбирают, оно просто есть, пока действует правило»). Порядок отбора тот же:
 * `when` уже прошло на фазе 3, здесь только форма выдачи.
 *
 * Неизвестный `propKey` (опечатка в данных) — ошибка в консоль, запись не
 * идёт в результат: молча пропавшее свойство оружия ищется днями, как и
 * неизвестный `kind`/источник значения выше.
 *
 * @returns {{ruleId:string, label:string, key:string, rating:number, rating2:number}[]}
 */
/**
 * Рейтинг выданного свойства: число — числом, формула («PR», «2d10+T.b» —
 * Дуга Электродуги, wdbc-rmrm9) — строкой, её дальше считает тот же движок,
 * что и рейтинги свойств самого оружия. Раньше Number() молча давал 0.
 */
function propRatingValue(v) {
  const s = String(v ?? "").trim();
  if (!s) return 0;
  return Number.isFinite(Number(s)) ? Number(s) : s;
}

export function weaponPropsFromRules(rules, ctx = {}) {
  const out = [];
  for (const rule of rules ?? []) {
    for (const effect of rule?.effects ?? []) {
      if (effect?.kind !== "grantWeaponProp") continue;
      if (!effectAppliesTo(effect.target, ctx)) continue;

      const key = String(effect.propKey ?? "").trim();
      if (!key || !Object.hasOwn(WEAPON_PROPERTIES, key)) {
        console.error(`Warhammer DBC | правило «${rule?.id ?? "без id"}»: неизвестное Особое Свойство Оружия «${effect.propKey}»`);
        continue;
      }
      out.push({
        ruleId: rule.id, label: effect.label ?? rule.label ?? rule.id,
        key, rating: propRatingValue(effect.rating), rating2: propRatingValue(effect.rating2)
      });
    }
  }
  return out;
}

/**
 * Доп. степени провала, если тест УЖЕ провален (wdbc-1rno: Sentient Cyst,
 * «+3 Провала при провале социального теста») — эффект `failDegMod`, тот же
 * принцип суммирования, что у `critRangeMod` выше (безусловно, не галочка),
 * но применяется ПОСЛЕ броска (`rules/kind-outcome.mjs::resolveKindOutcome`),
 * а не в модификаторах диалога — на успешный тест не влияет вовсе.
 *
 * @returns {number} сумма value всех подходящих failDegMod (может быть 0)
 */
export function failDegModFromRules(rules, ctx = {}) {
  let extra = 0;
  for (const rule of rules ?? []) {
    for (const effect of rule?.effects ?? []) {
      if (effect?.kind !== "failDegMod") continue;
      if (!effectAppliesTo(effect.target, ctx)) continue;
      extra += Number(effect.value) || 0;
    }
  }
  return extra;
}

/**
 * Скрипты Механики (kind:"script"), назначенные срабатывать автоматически по
 * исходу ЭТОГО теста (wdbc-1rno: «Полимат» — Крит на тесте Крафта, «Библиотека
 * Акаши» — Крит на тесте Знания). Здесь только ОТБОР подходящих (область +
 * side ещё не сверен с реальным success/crit — тот известен только после
 * броска) — сам запуск делает `rules/kind-outcome.mjs::resolveKindOutcome`,
 * у которого есть live `actor`/`item` для `executeItemCode`; здесь их нет
 * (список правил не хранит документы, только itemId/entryId — тот же
 * принцип, что у `grantItem` (`uuid`), эффекты остаются чистыми данными).
 *
 * @returns {{itemId:string, entryId:string, side:string, ruleId:string}[]}
 */
export function scriptTriggersFromRules(rules, ctx = {}) {
  const out = [];
  for (const rule of rules ?? []) {
    for (const effect of rule?.effects ?? []) {
      if (effect?.kind !== "scriptTrigger") continue;
      if (!effectAppliesTo(effect.target, ctx)) continue;
      out.push({ itemId: effect.itemId, entryId: effect.entryId, side: effect.side, ruleId: rule.id });
    }
  }
  return out;
}

/**
 * Автопровал теста (wdbc-x1nz.2.89, «Раны и Урон», «Статусы»: Ослеплённый
 * «автоматически проваливает тесты на BS») — эффект `autoFail`. Как и
 * `critRangeMod`, не галочка: провал не выбирают, он есть, пока действует
 * правило. Применяет его rules/kind-outcome.mjs::resolveKindOutcome (общий
 * исход теста Навыка/Характеристики); окно атаки считает свою строку
 * «Ослеплён» само (sheets/attack/mods.mjs) — поэтому области атаки сюда
 * писать не нужно, и `basedon:bs` атаку не подхватывает.
 *
 * @returns {{ruleId:string, label:string}[]} пустой — провала нет
 */
export function autoFailFromRules(rules, ctx = {}) {
  const out = [];
  for (const rule of rules ?? []) {
    for (const effect of rule?.effects ?? []) {
      if (effect?.kind !== "autoFail" || effect.ask) continue;
      if (!effectAppliesTo(effect.target, ctx)) continue;
      // degrees — сколько Провалов проставить (Рог Чумоноса: «автоматически
      // проваливает тесты T с 3 Провалами»); без поля — один, как у Ослеплённого.
      out.push({ ruleId: rule.id, label: effect.label ?? rule.label ?? rule.id,
                 degrees: Math.max(1, Math.trunc(Number(effect.degrees)) || 1) });
    }
  }
  return out;
}

/**
 * «Только Критический Успех» (эффект critSuccessOnly, 21.11.2026 — Скрытые
 * Узоры Ворона: «тесты на засекание работы Стоек Обмана пси-чутьём … что-то
 * обнаруживают только Критическим Успехом»). Обычный Успех такого теста
 * засчитывается Провалом; применяет rules/kind-outcome.mjs тем же путём, что
 * автопровал (строка «⛔» на карточке), после того как известен Крит.
 *
 * @returns {{ruleId:string, label:string, degrees:number}[]} пустой — ограничения нет
 */
export function critSuccessOnlyFromRules(rules, ctx = {}) {
  const out = [];
  for (const rule of rules ?? []) {
    for (const effect of rule?.effects ?? []) {
      if (effect?.kind !== "critSuccessOnly") continue;
      if (!effectAppliesTo(effect.target, ctx)) continue;
      out.push({ ruleId: rule.id, label: effect.label ?? rule.label ?? rule.id, degrees: 1 });
    }
  }
  return out;
}

/**
 * Потолок степени УСПЕХА (BONE-Head Огрина: «Любой тест I … при Успехе дает
 * не больше 1 Успеха») — эффект `successDegMax`. Несколько источников —
 * берётся самый строгий (наименьший). Применяет rules/kind-outcome.mjs
 * после всех надбавок к степени (Сверхъестественная Характеристика), а
 * Ассистентов — лист (sheets/actor-sheet.mjs), ПОСЛЕ них: книга ограничивает
 * итог, а не сырой бросок. На провал не влияет.
 *
 * @returns {{value: number, labels: string[]}|null} null — потолка нет
 */
export function successDegMaxFromRules(rules, ctx = {}) {
  let value = null;
  const labels = [];
  for (const rule of rules ?? []) {
    for (const effect of rule?.effects ?? []) {
      if (effect?.kind !== "successDegMax") continue;
      if (!effectAppliesTo(effect.target, ctx)) continue;
      const cap = Math.max(1, Number(effect.value) || 1);
      value = value == null ? cap : Math.min(value, cap);
      labels.push(effect.label ?? rule.label ?? rule.id);
    }
  }
  return value == null ? null : { value, labels };
}

/**
 * Фазы 1–3 целиком: контекст, сбор, отбор.
 *
 * Хук «dbc.collectRules» получает контекст и изменяемый список правил до
 * отбора — так сторонний модуль дописывает правила, и они просеиваются по `when`
 * наравне с остальными.
 *
 * `mods` — галочки на усмотрение игрока, `autoMods` — то, что применяется само
 * (`auto: true`, см. rollModsFromRules). Два списка, а не флаг в одном: их
 * складывают в Порог в разных местах формулы.
 *
 * @returns {{ctx: object, rules: object[], mods: object[], autoMods: object[], rerolls: object[]}}
 */
export function resolveTest(input = {}) {
  const ctx = buildTestContext(input);
  const bag = gatherRules(ctx.actor, ctx);
  callHook("dbc.collectRules", ctx, bag);
  const rules = selectRules(bag, ctx.actor, ctx);
  return {
    ctx, rules,
    mods: rollModsFromRules(rules, ctx),
    autoMods: rollModsFromRules(rules, ctx, { auto: true }),
    rerolls: rerollsFromRules(rules, ctx),
    crit: critModsFromRules(rules, ctx),
    weaponProps: weaponPropsFromRules(rules, ctx),
    failDegExtra: failDegModFromRules(rules, ctx),
    scriptTriggers: scriptTriggersFromRules(rules, ctx),
    autoFail: autoFailFromRules(rules, ctx),
    successDegMax: successDegMaxFromRules(rules, ctx)
  };
}
