// @isolate — сверяет точный список источников, которые даёт сам sources.mjs; в
// общем проекте реестр полный: setup-shared.mjs грузит все модули с источниками.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { matchRule, collectRules } from "../../module/rules/collect.mjs";
import { registerRuleSource, clearRuleSources, getRuleSources } from "../../module/rules/sources.mjs";
// Адъютант регистрирует себя САМ и из rules/sources.mjs намеренно не
// импортируется — иначе круг импортов подвешивает загрузку модулей
// (wdbc-795h, объяснение в шапке adjutant.mjs). Значит и здесь его надо
// загрузить явно, иначе список источников по умолчанию окажется неполным.
// В игре его тем же способом загружает точка входа warhammer-dbc.mjs.
import "../../module/rules/adjutant.mjs";

/** Снимок настоящих источников: тесты подменяют реестр и возвращают как было. */
const DEFAULT_SOURCES = getRuleSources();

const actor = ({ items = [], ...system } = {}) => ({
  system: { characteristics: {}, ...system },
  items
});

let errors;

beforeEach(() => {
  errors = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  errors.mockRestore();
});

describe("matchRule", () => {
  const rule = { id: "test", when: { race: ["astartes"], sizeMax: 1 } };

  it("все условия истинны", () => {
    expect(matchRule(rule, actor({ race: "astartes", sizeMod: 1 }), {})).toBe(true);
  });

  it("одно условие ложно", () => {
    expect(matchRule(rule, actor({ race: "astartes", sizeMod: 2 }), {})).toBe(false);
  });

  it("пустой when означает «всегда»", () => {
    expect(matchRule({ id: "always" }, actor(), {})).toBe(true);
  });

  it("неизвестный ключ условия даёт false и ошибку в консоль", () => {
    const typo = { id: "typo", when: { hasTallent: "Frenzy" } };
    expect(matchRule(typo, actor({ items: [{ type: "talent", name: "Frenzy" }] }), {})).toBe(false);
    expect(errors).toHaveBeenCalledOnce();
  });
});

describe("collectRules", () => {
  const ids = rules => rules.map(r => r.id);

  beforeEach(() => {
    clearRuleSources();
  });

  afterEach(() => {
    clearRuleSources();
    for (const [key, fn] of DEFAULT_SOURCES) registerRuleSource(key, fn);
  });

  it("собирает правила из всех источников", () => {
    registerRuleSource("первый", () => [{ id: "a" }]);
    registerRuleSource("второй", () => [{ id: "b" }]);
    expect(ids(collectRules(actor()))).toEqual(["a", "b"]);
  });

  it("отбрасывает правила с невыполненным условием", () => {
    registerRuleSource("раса", () => [
      { id: "a", when: { race: ["astartes"] } },
      { id: "b", when: { race: ["human"] } }
    ]);
    expect(ids(collectRules(actor({ race: "human" })))).toEqual(["b"]);
  });

  it("правило с overrides убирает вытесненное", () => {
    registerRuleSource("базовые", () => [{ id: "a" }]);
    registerRuleSource("расовые", () => [{ id: "b", overrides: ["a"] }]);
    expect(ids(collectRules(actor()))).toEqual(["b"]);
  });

  it("правило с невыполненным условием ничего не вытесняет", () => {
    registerRuleSource("базовые", () => [{ id: "a" }]);
    registerRuleSource("расовые", () => [{ id: "b", overrides: ["a"], when: { race: ["astartes"] } }]);
    expect(ids(collectRules(actor({ race: "human" })))).toEqual(["a"]);
  });

  it("взаимное вытеснение оставляет оба правила и пишет в консоль", () => {
    registerRuleSource("спорные", () => [
      { id: "a", overrides: ["b"] },
      { id: "b", overrides: ["a"] }
    ]);
    expect(ids(collectRules(actor()))).toEqual(["a", "b"]);
    expect(errors).toHaveBeenCalledOnce();
  });

  it("упавший источник не роняет сборку", () => {
    registerRuleSource("сломанный", () => { throw new Error("нет данных"); });
    registerRuleSource("рабочий",   () => [{ id: "a" }]);
    expect(ids(collectRules(actor()))).toEqual(["a"]);
    expect(errors).toHaveBeenCalledOnce();
  });

  it("контекст доходит до предикатов", () => {
    registerRuleSource("оружейные", () => [{ id: "a", when: { weaponClass: ["melee"] } }]);
    expect(ids(collectRules(actor(), { weapon: { system: { weaponClass: "melee" } } }))).toEqual(["a"]);
    expect(ids(collectRules(actor(), { weapon: { system: { weaponClass: "basic" } } }))).toEqual([]);
  });
});

describe("источники по умолчанию", () => {
  it("зарегистрированы основная книга (несёт и Аватар Резни, wdbc-shr), ситуативные штрафы, Состояния, раса, Пути Азуриан, Покровительство, Происхождение, предметы, Уравнитель, Шаман Зверолюдей, Синэстезия, Адъютант, Зависимость, Дредноут, Локус Неизбежности и Цель поддерживаемой психосилы", () => {
    // Порядок здесь — порядок регистрации, а он определяет порядок обхода в
    // gatherRules. Адъютант стоит после Синэстезии не по смыслу, а потому что
    // его файл загружается импортом выше; список сверяется как множество,
    // чтобы не превращать тест в заложника порядка импортов.
    // opposedTarget (wdbc-1rno, 09.09.2026) — Уравнитель, переброс, который
    // ЦЕЛЬ навязывает атакующему (обратное направление от "items").
    // psychicSustainTarget (wdbc-lmd2, найдено внутри wdbc-q0q8) — Dragon
    // Scales/Wings of the Phoenix: психосила даёт способность цели каста, не
    // владельцу.
    // avatarOfSlaughter (wdbc-shr, находка 1) БОЛЬШЕ НЕ отдельный ключ —
    // единственное статичное правило Аватара Резни слито в CORE_RULES,
    // отдаётся источником "core" вместе с остальной основной книгой.
    // hatred (wdbc-1rno, 12.09.2026) — первый реальный потребитель целей
    // Таланта: +10 рукопашная/переброс социального теста против цели
    // Ненависти.
    // devourerOfKnowledge (wdbc-1rno, 12.09.2026) — Навыки, украденные
    // ПЕРМАНЕНТНО (9 дней подряд), считаются Дружественными для Продвижения.
    // prophetOfGallerpox (wdbc-1rno.1, 15.09.2026) — штраф −30 против ядов
    // не-Нурглитам на сцене заражённого Vehicle/Ship-актора.
    // resilienceTalents (глава 3, 18.10.2026) — Сопротивление и Декаданс: +10 на
    // тесты своей специализации / Зависимости.
    // leadershipTalents (глава 3, 19.10.2026) — Rancor/Злопамятность: +10 на
    // Команду против цели Ненависти (+1 к максимуму Успехов от Риска — вне
    // реестра, чистая функция rancorRiskCapBonus в sheets/squad-sheet.mjs).
    // warpTouchedHealMistrust (wdbc-1rno.26, 02.10.2026) — Затронутый Варпом,
    // субмутация 10: −10 на все тесты, кроме T, час после чужого лечения.
    // occultistTalents (глава 3, перепроверка Sahara 3-2a39, 19.10.2026) —
    // Glorious Purpose (Inf вместо W/F против демона) и половина Infernal
    // Master (FL(Daemons)(W) вместо Command против демона).
    // socialTalents (глава 3, 23.10.2026) — Peer/Связи, Good Reputation/Хорошая
    // Репутация, Enemy/Враг: +10/+10/−10×Уровень на социальный тест против
    // группы из system.targets Таланта.
    // rage (Sahara 3-861e, 23.10.2026) — Ярость: −20 на тесты BS, I и F по
    // состоянию system.inRage, без Таланта (rules/rage.mjs).
    // situationalSocialTalents (Sahara 3-5e84/3-scope, 24.10.2026) — галочки
    // Лица в Толпе (F вместо A), Жалких Слабаков (±10) и −30 Идолопоклонника.
    // commandSubstitution (фикс 19.10.2026, независимое ревью) — Living
    // Legend и Infernal Master конкурируют за skill:command, действует
    // только бо́льшая подмена; "skill:command" убран из leadershipTalents и
    // occultistTalents.
    expect([...getRuleSources().map(([key]) => key)].sort())
      .toEqual(["addiction", "adjutant",
                // apothecarion / asphyx (инструменты и боеприпасы, тред Кода #25) — галочки Апотекариона, −30 отравленному Асфиксом.
                "apothecarion", "asphyx",
                // astartesElite (21.11.2026) — дары соратникам Герольда и др., знамя Ни Шагу Назад.
                "astartesElite",
                // attackedMods (пачка Ж, тред Кода #13) — Голографическая Вуаль и Саванпсалм: штраф атакующему.
                "attackedMods", "awarenessLight", "awarenessTalents", "balefulDirge", "beastmanShaman",
                // blossomStrains (30.11) — штаммы Цветения (rules/blossom-strains.mjs).
                // bloodWarpHex (597-r6, тред Кода #12) — Взрыв Варпа Замены Крови.
                // brotherhoodArm (05.12) — Дар «Братство»: галочка «рукой демона» (rules/brotherhood-arms.mjs).
                "bloodWarpHex", "blossomStrains", "boneless", "brotherhoodArm",
                // cellularControl, daemonWeaponHeld, doctrinaSeraph, owlFeatherSense, shieldStealth (тред Кода #10, 30.11).
                "cellularControl", "cogitorAccel", "commandSubstitution",
                "conditions", "core",
                // cruelSun (снаряжение С-3б, 01.12.2026) — Жестокое Солнце: −20 к Морали Лоялистам на сцене.
                "cruelSun",
                "daemonInevitability", "daemonWeaponAuras", "daemonWeaponHeld",
                // darkApostle (Тёмный Апостол, Sahara 1-54b9) — Литания Слаанеш: +30 на Командование Апостола.
                "darkApostle", "devourerOfKnowledge",
                // diseaseEscalation (29.11) — Чума Разрушения: −20 за день болезни ко всем тестам.
                "diseaseEscalation",
                // diseaseSymptoms (29.11) — Мемовирус и Вирус Облитератора на тестах (rules/disease-symptoms.mjs).
                "diseaseSymptoms", "doctrinaSeraph", "dreadnought",
                // drugActive (сверка core, пачка 4) — «+X на тесты» действующего препарата.
                "drugActive",
                // drugWithdrawal (wdbc-gyqf2, 25.10.2026) — штраф зависимого наркотика, пока доза просрочена.
                "drugWithdrawal",
                // eliteMech2 (21.11.2026) — пачка элитных архетипов mech2 (rules/mech2-sources.mjs).
                "eliteMech2",
                // gearPowerAura (снаряжение С-3, 01.12.2026) — Ошейник Кхорна: −30 к психотестам в 16 м.
                "gearPowerAura",
                // gladiatorArena (Гладиатор, 21.11.2026) — Бестиарий: второй бонус Момента против естественного оружия.
                "gladiatorArena",
                "hatred", "homeworld",
                // imperative (core-7 п.6) — Защитник/Завоеватель: ±30 к тестам BS/WS от носителя Императива.
                "imperative",
                // infoVigil (Ноосферное Сканирование ч.2) — Инфо Бдение: Преимущество на Сканирование.
                "infoVigil",
                // infrasong (пачка Ж, тред Кода #13) — Обряды Ужаса и Трепета: −3×I.b слушателям.
                "infrasong", "items",
                // khorneBerserker (Берсерк Кхорна, Sahara 1-54b9) — Гвозди Мясника вне Ярости и Закалённое в Крови.
                "khorneBerserker",
                "leadershipTalents", "legacyBloodPsychic", "legacyDistractingCharSwap", "legacyExcess", "legacyGuardian",
                "legacyInstinctiveDisarm", "legacyQuietAwareness", "legacyWrath",
                // legionCulture (core-11 п.4.2) — перебросы Культур Легионов раз за сцену.
                "legionCulture",
                // logis (Логис фаза 2, core стр. 386–388) — Рутина, Пророчество, Логарифм в ответе, Логис Ввод.
                "logis",
                // lostHopeBell (снаряжение С-3, 01.12.2026) — Колокол Утраченной Надежды: −20 к Морали слышавшим не-нурглитам.
                "lostHopeBell",
                // noiseMarine (Шумовой Десантник, Sahara 1-54b9) — Пьянящий Рёв (+2 за участника боя) и Боль Это Наслаждение (+10 за уровень).
                // monodevotant (Монозависимый, 20.11.2026) — ломка без субстанции, правило от времени мира.
                "monodevotant",
                // nightmarescope (снаряжение С-3б) — Кошмароскоп: −3×Успехи жертве против носителя.
                "nightmarescope",
                "noiseMarine", "nullZones",
                "occultistTalents", "opposedTarget",
                // ordnanceRecoil (сверка core, пачка 2) — Артиллерия: −30 к прочим атакам до начала своего Хода.
                "ordnanceRecoil", "owlFeatherSense", "paths", "patron",
                // pentagrammicSeals / phantasmField (моды оружия, 01.12.2026) — Печати с Истинным Именем, Фантазм Поле.
                "pentagrammicSeals", "phantasmField", "possessionSwap",
                // possessionWeaponGifts (Разобрать m9zer, 20.11.2026) — Дары-усилители на слитом оружии.
                "possessionWeaponGifts", "prophetOfGallerpox",
                // requisitionTalents (Sahara peer-ancient-warrior-…, 25.10.2026) — галочки и +20 теста «Достать снаряжение».
                "psyArms", "psyBody", "psyCreatures", "psyFields", "psychicSustainTarget", "race", "rage",
                // ravenHiddenPatterns (Ворон, 21.11.2026) — Скрытые Узоры: Стойку засекает только Критический Успех.
                "ravenHiddenPatterns", "requisitionTalents", "resilienceTalents",
                // revenantDreadForm (допы 20:40, тред Кода #12) — Грозная Форма Ревенанта: −10 к атакам по нему.
                "revenantDreadForm", "serumHook",
                // sharedConsciousness (Кенетаи, 21.11.2026) — Общее Сознание: +2/+5 к тестам WS за связанного в радиусе.
                "sharedConsciousness", "shieldStealth", "signum", "situational", "situationalSocialTalents", "skitarii", "socialTalents", "synesthesia", "targetSocialTalents",
                // tipOfSpear (Острие Копья, 20.11.2026) — бесплатный переброс атаки по знаку Глашатая.
                // terrorGround (29.11) — Храм Ужаса Братства Ночи: ритуал на ужасающей местности +3 за Успех.
                // techZoneWeapons (пачка Ж, тред Кода #13) — оружие в шаблоне Смазки/Заклинивания.
                // tempormortis (тред Кода #26) — замедленный Темпормортисом: −10 на Избегания.
                "techZoneWeapons", "tempormortis", "terrorGround",
                "tipOfSpear",
                // toolAuras (инструменты, 01.12.2026) — Нуль Жезл и Стаммер.
                "toolAuras",
                // vitkis (Виткис, 21.11.2026) — Провидец Войны и Книга Битвы.
                "vitkis",
                // woundAura (Рана в Реальности, Sahara 3-28, пачка I2, 26.10.2026) — −5 Пси-чутьё и +10 Варп-Нестабильность в ауре.
                "warpTouchedHealMistrust", "woundAura", "yigori"]);
  });

  // Наполнена пока одна раса (этап 3 плана), у остальных поле rules пустое.
  it("раса без правил даёт пустую сборку и не жалуется", () => {
    const hero = actor({ race: "human", items: [{ type: "homeworld", system: { key: "hive" } }] });
    expect(collectRules(hero)).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });

  it("раса с правилами отдаёт их через настоящий источник", () => {
    const hero = actor({ race: "astartes", size: 1, items: [] });
    expect(collectRules(hero).map(r => r.id)).toContain("astartes.physiology");
    expect(errors).not.toHaveBeenCalled();
  });
});
