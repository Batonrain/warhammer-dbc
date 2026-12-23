// module/sheets/item-picker.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Общий пикер Талантов и Черт. Изначально жил в листе персонажа, но им уже
//  пользуется Орда; поэтому расчёт и диалог принимают актора, а не лист.
// ════════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS, APTITUDES } from "../constants/characteristics.mjs";
import { LITANY_SPEC_OPTIONS } from "../rules/gunsmith-talents.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../constants/skills.mjs";
import { confirmXpSpend } from "../apps/xp-afford.mjs";
import { talentCostXP, charAptitudeSet, ALIGN_LABEL,
         raceAllyTalent, dynamicAptKind, CHAR_APTITUDES,
         resolveTalentAptitudes, resolveCharCat, resolveSkillCat, resolveTalentCat } from "../constants/advancement.mjs";
import { cultureCat } from "../constants/legions.mjs";
import { resolveAptitudeOverride } from "../rules/aptitude-overrides.mjs";
import { talentPriceReason, cultFxOf } from "../rules/advance-category.mjs";
import { checkRequirement, checkBeyondHumanChar, checkMasteryTarget } from "../constants/talent-requirements.mjs";
import { isBeyondHuman, BEYOND_HUMAN_CHARS, BEYOND_HUMAN_MIN_CHAR } from "../rules/beyond-human.mjs";
import { createOrRankTalent } from "../rules/duplicate-grants.mjs";
import { DREADNOUGHT_PILOT_FLAG } from "../rules/dreadnought.mjs";
import { masteryTargets, masteryTarget, masteryAptitudes } from "../rules/mastery-targets.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { ORDER_NO_FORMATION_TALENTS, isFormationTalent } from "../rules/aversion-to-order.mjs";
import { isPossessed, hasEliteArchetype } from "../rules/predicates.mjs";
import { isMinionTalent } from "../rules/minion-build.mjs";
import { itemIs } from "../rules/item-marker.mjs";
import { CAP_TWO_WEAPON, SPEC_LABELS } from "../rules/dual-wield.mjs";
import { promptMinionSlot, applyMinionSlot } from "../apps/minion-talent.mjs";
import { isCannonFodder, promptCannonFodderMinion, applyCannonFodderPick } from "../apps/cannon-fodder.mjs";
import { centerPicker, pickerPos } from "./picker-ui.mjs";
import { arsenalSpecKind, arsenalSpecOptions } from "../constants/weapon-categories.mjs";
import { esc } from "../helpers/utils.mjs";
import { TRAIT_LIB_PACKS, TALENT_LIB_PACKS } from "../constants/library-packs.mjs";

/**
 * Талант из дерева «Дополнительных Талантов» Элитного архетипа несёт гейт не
 * в `system.requirement` (там — зависимость внутри дерева, «Нет» или другой
 * Талант), а в `system.specialization`. Без отдельной проверки пикер вообще
 * не смотрит на это поле — персонаж без архетипа видел и мог купить любой
 * его Талант, как только выполнялось внутридревесное «Нет». Возвращает
 * true/false, если это гейт архетипа, иначе null (требование навыка/
 * снаряжения не при чём).
 *
 * Формат специализации у существующих 58 архетипов и у новых различается:
 * старые пишут только русскую половину («Элитный архетип: Архимаг»), новые —
 * полное двуязычное имя («Элитный архетип: Felarch / Феларх»). Наличие
 * архетипа проверяет канон hasEliteArchetype (rules/predicates.mjs): сверка
 * по любой половине с любой стороны И по всем трём источникам — предмет,
 * строка шапки, список дополнительных. Раньше здесь смотрели только предметы,
 * и персонаж с архетипом, вписанным строкой (со старого листа), гейт не
 * проходил (wdbc-91o8).
 */
export function archetypeGateOk(actor, specialization) {
  const m = /^Элитный архетип:\s*(.+)$/.exec(String(specialization || "").trim());
  if (!m) return null;
  if (!m[1].split("/").some(s => s.trim())) return null;
  return hasEliteArchetype(actor, m[1]);
}

/**
 * Категория таланта для расчёта цены: раса может делать талант всегда
 * Дружественным (Total Recall у Астартес — статичный список RACE_ALLY_TALENTS)
 * или субраса — Дружественным/Враждебным через Конструктор Механики
 * (Африэль/Эльданар/Серый Человек, wdbc-zk69, resolveAptitudeOverride), иначе
 * решает культура легиона.
 */
export function talentCategory(actor, name, folder = "") {
  if (raceAllyTalent(actor?.system?.race, name)) return "ally";
  return resolveAptitudeOverride(actor, "talent", name, folder)
    ?? cultureCat("talent", name, folder, cultFxOf(actor));
}

/**
 * Запрет ОДНОГО Таланта (не папки) по условиям листа: Отвращение к Порядку
 * Зверолюда — «не может получать бонусов от Талантов Combat Formation и Iron
 * Discipline, или использовать их самому» (order.noFormationTalents).
 * null — можно; иначе причина для 🔒.
 */
export function talentRowLock(actor, kind, name) {
  if (kind !== "talent" || !isFormationTalent(name)) return null;
  return hasRuleFlag(actor, ORDER_NO_FORMATION_TALENTS)
    ? "Отвращение к Порядку: Зверолюд не может пользоваться этим Талантом" : null;
}

/**
 * Доступность целой папки-группы в пикере Талантов по условиям листа
 * (не путать с requirement отдельного таланта — тут гейтится вся папка).
 * Возвращает null (открыто) либо причину блокировки для бейджа/тултипа.
 */
export function talentGroupLock(actor, kind, parent, folderName) {
  if (kind !== "talent") return null;

  // Гейт из :137/:145 ниже (Геносемя/Дредноуты) — эталон, по которому переведены
  // остальные ветки (wdbc-sauo): вместо `race`/`legion===`/точного имени
  // предмета код спрашивает возможность у общего реестра правил
  // (module/rules/flags.mjs), а возможность раздаёт раса/легион/предмет своими
  // ДАННЫМИ (module/rules/sources.mjs, module/rules/library/*.mjs). Новая раса
  // или новый предмет с той же способностью получает ту же папку без правки
  // этого файла — а не так, как раньше, когда вторая раса с Геносеменем
  // требовала бы новой строки здесь.
  if (parent === "Книга Пустоты" && folderName === "Ген навигатора") {
    return hasRuleFlag(actor, "talents.navigatorGen") ? null : "Нужна Черта Navigator's Gen / Ген Навигатора";
  }
  if (parent === "Элитные архетипы") {
    // НЕ переведено на hasRuleFlag, хотя и попало в опись гейтов wdbc-sauo:
    // здесь папка ИМЕНЕМ указывает, какой конкретно из 58+ архетипов её
    // отпирает — заводить статичный capabilityKey на каждый архетип означало
    // бы вернуть тот же хардкод «нового архетипа» другим способом. Архетип
    // бывает и предметом на листе, и строкой в шапке: предметом — когда куплен
    // пикером, строкой — когда вписан руками или пришёл со старого листа.
    // Сверку ведёт канон hasEliteArchetype — билингвально, а не точным
    // равенством строк: у старых листов записана одна половина имени (wdbc-91o8).
    const has = hasEliteArchetype(actor, folderName);
    return has ? null : `Нужен Элитный архетип «${folderName}»`;
  }
  if (parent === "Таланты одержимых") {
    // Тот же предикат, что открывает вкладку Одержимого на листе — иначе
    // вкладка есть (Элитный архетип «Одержимый»), а Дары купить нельзя.
    return isPossessed(actor) ? null
      : "Нужна включённая опция «Одержимый» (вкладка Записи) или Элитный архетип «Одержимый»";
  }
  if (parent === "Таланты Астартес" && folderName === "Повелители Ночи") {
    return hasRuleFlag(actor, "talents.nightLords") ? null : "Нужно Геносемя Повелителей Ночи (или одной из их варбанд)";
  }
  if (parent === "Книга Пустоты" && folderName === "Псайкер") {
    return hasRuleFlag(actor, "talents.psyker") ? null : "Нужен Пси-Рейтинг больше 0";
  }
  if (!parent && folderName.startsWith("Экзодиты — ")) {
    return hasRuleFlag(actor, "talents.exodite") ? null : "Нужна раса Экзодит";
  }
  if (!parent && folderName === "Друкхари") {
    return hasRuleFlag(actor, "talents.drukhari") ? null : "Нужна раса Друкхари";
  }
  if (!parent && folderName === "Азуриани") {
    return hasRuleFlag(actor, "talents.azuriane") ? null : "Нужна раса Азуриане";
  }
  if (!parent && folderName.startsWith("Арлекины — ")) {
    return hasRuleFlag(actor, "talents.harlequin") ? null : "Нужна раса Арлекин";
  }
  if (!parent && folderName === "Иннари") {
    return hasRuleFlag(actor, "talents.ynnari") ? null : "Нужна раса Иннари";
  }
  if (!parent && folderName === "Псайкана") {
    return hasRuleFlag(actor, "talents.psyker") ? null : "Нужен Пси-Рейтинг больше 0";
  }
  if (!parent && folderName === "Скитарии") {
    return hasRuleFlag(actor, "talents.skitarii") ? null : "Нужны установленные Боевые Латы Скитарии";
  }
  // Таланты Боли — та же способность расы, что и папка «Друкхари» выше: обе
  // отпирает Друкхари-семья (сама раса и три её субрасы), поэтому один и тот
  // же флаг, не отдельная копия списка.
  if (!parent && folderName === "Таланты Боли") {
    return hasRuleFlag(actor, "talents.drukhari") ? null : "Нужна раса Друкхари";
  }
  if (!parent && (folderName === "Механикум" || folderName === "Техномистик")) {
    return hasRuleFlag(actor, "talents.mechanicum") ? null : "Нужна Черта Mechanicum Implants / Импланты Механикум";
  }
  // Возможность, а не раса: доступ открывает правило «astartes.geneseed»
  // (module/rules/library/astartes.mjs). Любая другая раса с Геносеменем
  // получит ту же папку из своих данных, без правки этой строки.
  if (!parent && folderName === "Геносемя") {
    return hasRuleFlag(actor, "talents.geneSeed") ? null : "Нужно Геносемя (раса Астартес)";
  }
  // Таланты субрас Зверолюда (корбук, глава I): «Также дает доступ к
  // следующему Таланту» — папку отпирает любая из четырёх субрас (запись
  // Конструктора на субрасе), а какой именно Талант чей — Требование
  // «Субраса …» самого Таланта (constants/talent-requirements.mjs).
  if (!parent && folderName === "Субрасы Зверолюдов") {
    return hasRuleFlag(actor, "talents.beastmanSubrace") ? null : "Нужна субраса Зверолюда (Слаангор, Пестигор, Кхорнгор или Тзаангор)";
  }
  // Таланты Дредноутов (Книга Машин, стр. 58) книга даёт только заключённому в
  // саркофаг. Возможность раздаёт источник «dreadnought» (module/rules/
  // sources.mjs) по месту экипажа с ролью «пилот» — то есть по связи, которая
  // живёт на ЧУЖОМ акторе, и в полях самого персонажа её не найти.
  if (!parent && folderName === "Дредноуты") {
    return hasRuleFlag(actor, DREADNOUGHT_PILOT_FLAG)
      ? null : "Нужно быть назначенным пилотом Дредноута";
  }
  return null;
}

/**
 * Список вариантов привязки для Mastery / Beyond Human (стр. 62) с ценой
 * каждого: талант наследует ОБЕ склонности выбранной Характеристики/Навыка.
 * @returns {{key,label,apts,cat,cost}[]} отсортировано по возрастанию цены
 */
export function dynamicTalentOptions(actor, doc, kind, charApts) {
  const defs = { skills: SKILLS_DEF, groupSkills: GROUP_SKILLS_DEF };
  const tier = doc.system?.tier || 3;
  // «Мастерство» владеет не абстрактным Навыком, а конкретным: у групп это
  // специализация («Запретные знания (Демоны)»), и склонности берутся у неё —
  // у Навигации (Варп) первая склонность Воля, а не Интеллект группы.
  // За Гранью Человека — девять специализаций книги, без Влияния (стр. 62).
  const bh   = isBeyondHuman(doc);
  const src  = kind === "char"
    ? Object.entries(CHAR_APTITUDES)
        .filter(([k]) => !bh || BEYOND_HUMAN_CHARS.includes(k))
        .map(([k]) => [k, CHARACTERISTICS[k]?.label || k.toUpperCase()])
    : masteryTargets().map(t => [t.key, t.label]);
  return src.map(([key, label]) => {
    const apts = kind === "char"
      ? resolveTalentAptitudes(doc.name, doc.system?.aptitudes || [], key, defs)
      : masteryAptitudes(key);
    // Категория берётся по САМОЙ характеристике/навыку, к которой привязан
    // динамический талант (стр. 62) — не по его собственному имени/Богу,
    // тем же принципом, что и у Склонностей (resolveTalentAptitudes выше).
    let cat;
    if (kind === "char") {
      cat = resolveCharCat(key, charApts, actor);
    } else {
      const [groupKey, spec] = String(key).split(":");
      cat = resolveSkillCat(groupKey, spec || "", apts, charApts, actor);
    }
    // Требование Таланта — «Характеристика 70» / «Навык+30» — относится к
    // ВЫБРАННОЙ привязке, а не к листу целиком (стр. 62). Миньон Хаоса
    // ходит тем же путём, но требований такого рода не несёт.
    const unmet = dynamicRequirementGap(actor, doc, kind, key);
    return { key, label, apts, cat, cost: talentCostXP(tier, apts, charApts, cat), unmet };
  }).sort((a, b) => (a.unmet ? 1 : 0) - (b.unmet ? 1 : 0)
                    || a.cost - b.cost || a.label.localeCompare(b.label, "ru"));
}

/**
 * Чего не хватает выбранной привязке Mastery / Beyond Human: пустая строка —
 * требование выполнено (или не определилось, ложное предупреждение хуже
 * молчания, как в checkRequirement).
 */
export function dynamicRequirementGap(actor, doc, kind, key) {
  if (kind === "char" && isBeyondHuman(doc)) {
    if (checkBeyondHumanChar(actor, key, BEYOND_HUMAN_MIN_CHAR) !== false) return "";
    const total = Number(actor?.system?.characteristics?.[key]?.total) || 0;
    return `${CHARACTERISTICS[key]?.abbr ?? key} ${total} < ${BEYOND_HUMAN_MIN_CHAR}`;
  }
  if (kind === "skill") {
    if (checkMasteryTarget(actor, masteryTarget(key), 30) !== false) return "";
    return "Навык ниже +30";
  }
  return "";
}

/** Компактная запись «мин–макс XP» для бейджа в пикере. */
export function dynamicTalentCostRange(actor, doc, charApts, kind) {
  const opts = dynamicTalentOptions(actor, doc, kind, charApts);
  if (!opts.length) return "?";
  const lo = opts[0].cost, hi = opts[opts.length - 1].cost;
  return lo === hi ? String(lo) : `${lo}–${hi}`;
}

/**
 * Диалог привязки Mastery / Beyond Human: выбор Характеристики или Навыка,
 * от которого талант берёт склонности (и, как следствие, цену).
 */
export function promptDynamicAptTalent(actor, doc, kind, charApts) {
  const opts = dynamicTalentOptions(actor, doc, kind, charApts);
  const what = kind === "char" ? "Характеристика" : "Навык";
  const rows = opts.map(o =>
    `<option value="${esc(o.key)}" data-cost="${o.cost}" data-cat="${o.cat}">
       ${o.unmet ? "⚠ " : ""}${esc(o.label)} — ${o.cost} XP (${ALIGN_LABEL[o.cat]})${o.unmet ? ` — не хватает: ${esc(o.unmet)}` : ""}
     </option>`).join("");

  return new Promise(resolve => {
    new Dialog({
      title: `${doc.name}: выбор привязки`,
      content: `
        <form class="wh-dyn-apt">
          <p class="dyn-hint">Талант наследует склонности выбранн${kind === "char" ? "ой Характеристики" : "ого Навыка"}
             (стр. 62), поэтому от выбора зависит цена (стр. 23-24).</p>
          <div class="atk-dlg-row">
            <label>${what}:</label>
            <select id="dyn-apt-sel" class="pm-input pm-wide">${rows}</select>
          </div>
          <div class="dyn-preview" id="dyn-preview"></div>
        </form>`,
      buttons: {
        ok: {
          label: "Купить",
          callback: html => {
            const key = String(html.find("#dyn-apt-sel").val() || "");
            resolve(opts.find(o => o.key === key) || null);
          }
        },
        cancel: { label: "Отмена", callback: () => resolve(null) }
      },
      default: "ok",
      close: () => resolve(null),
      render: html => {
        const upd = () => {
          const o = opts.find(x => x.key === String(html.find("#dyn-apt-sel").val() || ""));
          if (!o) return;
          html.find("#dyn-preview").html(
            `<span class="pick-cost cost-${o.cat}">${o.cost} XP</span>
             <span class="dyn-apts">склонности: ${o.apts.map(a => APTITUDES[a] || a).join(" + ")}</span>` +
            (o.unmet ? `<div class="dyn-unmet" style="color:#ff8a8a">⚠ Требование Таланта не выполнено: ${esc(o.unmet)}</div>` : ""));
        };
        html.find("#dyn-apt-sel").on("change", upd);
        upd();
      }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-dyn-apt-dialog"], width: 460 }).render(true);
  });
}

/**
 * Диалог выбора специализации Weapon Training / Melee Training (стр. 62):
 * одна категория из фиксированного списка (module/constants/weapon-categories.mjs),
 * а не вся строка шаблона разом — иначе module/rules/weapon-training.mjs не
 * смог бы сравнить владение с категорией конкретного оружия.
 */
export function promptArsenalSpec(doc, kind) {
  return promptSpecChoice(doc, arsenalSpecOptions(kind));
}

/**
 * Выбор ОДНОЙ специализации Таланта из готового списка. Общий для Weapon/
 * Melee Training (категории оружия) и для «Два Оружия» (сторона Таланта):
 * шаблон пака хранит все варианты через запятую, и без выбора эта строка
 * скопировалась бы на лист целиком — то есть механика не смогла бы сравнить
 * купленное с тем, что нужно на конкретную атаку.
 */
export function promptSpecChoice(doc, opts) {
  const rows = opts.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
  return new Promise(resolve => {
    new Dialog({
      title: `${doc.name}: выбор специализации`,
      content: `
        <form class="wh-dyn-apt">
          <div class="atk-dlg-row">
            <label>Специализация:</label>
            <select id="arsenal-spec-sel" class="pm-input pm-wide">${rows}</select>
          </div>
        </form>`,
      buttons: {
        ok: { label: "Купить", callback: html => resolve(String(html.find("#arsenal-spec-sel").val() || "")) },
        cancel: { label: "Отмена", callback: () => resolve(null) }
      },
      default: "ok",
      close: () => resolve(null)
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-dyn-apt-dialog"], width: 380 }).render(true);
  });
}

/**
 * Проходит ли строка каталога фильтры (данные строки — её data-атрибуты).
 * Цены нет у Талантов, чьи Склонности выбирают при покупке: «По карману» их
 * оставляет, решать за игрока нечего.
 */
export function pickRowMatches({ name = "", tier, req, cost }, { q = "", tier: only = 0, req: metOnly = false, afford = false, xp = 0 } = {}) {
  if (q && !name.includes(q)) return false;
  if (only && Number(tier) !== only) return false;
  if (metOnly && req === "fail") return false;
  return !(afford && cost !== "" && Number(cost) > xp);
}

/**
 * Пикер добавления Талантов/Черт прямо с листа (без лазания в компендиум).
 * Группировка по типам корбука (папки компендиума, стр. 62-105) + Аэльдари.
 * Поиск, раскрытие описания стрелкой, добавление по «＋». kind: "talent"|"trait".
 * tier — с каким фильтром уровня открыть список Талантов (0 — все уровни).
 */
export async function openItemPicker(actor, kind, { tier: onlyTier = 0 } = {}) {
  const PACKS = { trait: TRAIT_LIB_PACKS, mutation: ["warhammer-dbc.mutations"],
                  talent: TALENT_LIB_PACKS };
  const packNames = PACKS[kind] || PACKS.talent;
  const docs = [];
  for (const packName of packNames) {
    const pack = game.packs.get(packName);
    if (!pack) { ui.notifications.warn(`Компендиум не найден: ${packName}`); continue; }
    docs.push(...await pack.getDocuments());
  }
  // Группировка по папкам (учёт родителя) + порядок по folder.sort (порядок корбука).
  const groups = new Map();
  for (const d of docs) {
    const f = d.folder;
    const parent = f?.folder?.name || "";
    const label  = f ? (parent ? `${parent} · ${f.name}` : f.name) : "Прочее";
    const sort   = (f?.folder?.sort ?? 900000) * 1000 + (f?.sort ?? 0);
    const lock   = f ? talentGroupLock(actor, kind, parent, f.name) : null;
    if (!groups.has(label)) groups.set(label, { sort, items: [], lock });
    groups.get(label).items.push(d);
  }
  const ordered = [...groups.entries()].sort((a, b) => a[1].sort - b[1].sort || a[0].localeCompare(b[0], "ru"));
  const kindLabel = kind === "trait" ? "черты" : (kind === "mutation" ? "мутации" : "таланта");
  // Склонности персонажа — для авто-цены таланта (стр. 23-24).
  // У Орды нет ни Склонностей, ни Опыта: цены не показываем и не начисляем.
  const hasXP    = Array.isArray(actor.system.aptitudes);
  const charApts = charAptitudeSet(actor.system.aptitudes || []);

  const body = ordered.map(([label, g]) => {
    const rows = g.items
      .sort((a, b) => ((a.system.tier || 0) - (b.system.tier || 0)) || a.name.localeCompare(b.name, "ru"))
      .map(d => {
        const tier = (kind === "talent" && d.system.tier) ? `<span class="pick-tier">Ур.${d.system.tier}</span>` : "";
        // Требования сверяются с листом: невыполненные подсвечиваются красным.
        let chk  = d.system.requirement ? checkRequirement(actor, d.system.requirement)
                                        : { state: "ok", unmet: [] };
        // Гейт Элитного архетипа лежит в Специализации, не в Требовании (см.
        // archetypeGateOk) — красит строку независимо от того, что решило
        // внутридревесное требование выше.
        const archGate = archetypeGateOk(actor, d.system.specialization);
        if (archGate === false) {
          chk = { state: "fail", unmet: [...chk.unmet, d.system.specialization] };
        }
        const reqTitle = chk.state === "fail"
          ? `Не выполнено: ${esc(chk.unmet.join(", "))}`
          : (chk.state === "unknown" ? "Требование не удалось проверить автоматически" : "Требования выполнены");
        const req  = d.system.requirement
          ? `<span class="pick-req pick-req-${chk.state}" title="${reqTitle}">${esc(d.system.requirement)}</span>`
          : "";
        const ben  = esc(d.system.benefit || d.system.description || "—");
        let cost = "", price = "";
        if (kind === "talent" && hasXP) {
          // Mastery / Beyond Human наследуют склонности выбранной Х-ки/Навыка
          // (стр. 62) — цена станет известна только после выбора привязки.
          const dyn = dynamicAptKind(d.name);
          if (dyn) {
            const range = dynamicTalentCostRange(actor, d, charApts, dyn);
            cost = `<span class="pick-cost cost-dyn" title="Склонности «как у ${dyn === "char" ? "Характеристики" : "Навыка"}» — цена зависит от выбора при покупке (стр. 62)">${range} XP</span>`;
          } else {
            const forced = talentCategory(actor, d.name, d.folder);
            const cat = forced || resolveTalentCat(d.name, d.system.aptitudes || [], charApts, actor,
              { specialization: d.system.specialization });
            const xp  = talentCostXP(d.system.tier, d.system.aptitudes || [], charApts, forced,
              { name: d.name, patron: actor.system.patronGod, actor, specialization: d.system.specialization });
            // Причина — по тому же режиму цены, что и категория выше (task-bd8d):
            // при Покровительстве цена считается по Покровителю, а не по Склонностям.
            const why = talentPriceReason(actor, d, charApts, { forced });
            price = xp;
            cost = `<span class="pick-cost cost-${cat}" title="${ALIGN_LABEL[cat]} — ${why}">${xp} XP</span>`;
          }
        }
        const lock = g.lock || talentRowLock(actor, kind, d.name);
        const addBtn = lock
          ? `<button type="button" class="pick-add" data-id="${d.id}" disabled title="${esc(lock)}">🔒</button>`
          : `<button type="button" class="pick-add" data-id="${d.id}" title="Купить и добавить на лист">＋</button>`;
        return `<div class="pick-row${chk.state === "fail" ? " pick-unmet" : ""}${lock ? " pick-row-locked" : ""}" data-name="${esc(String(d.name).toLowerCase())}" data-req="${chk.state}" data-tier="${d.system.tier || 0}" data-cost="${price}">
          <div class="pick-head">
            <button type="button" class="pick-exp" title="Показать описание">▸</button>
            <span class="pick-name" title="Раскрыть">${esc(d.name)}</span>${tier}${req}${cost}
            ${addBtn}
          </div>
          <div class="pick-desc" style="display:none;">${ben}</div>
        </div>`;
      }).join("");
    const unmet = (rows.match(/class="pick-row[^"]*pick-unmet/g) || []).length;
    const lockHtml = g.lock
      ? `<span class="pick-count pick-count-locked" title="${esc(g.lock)}">🔒 ${esc(g.lock)}</span>` : "";
    return `<div class="pick-group pick-collapsed${g.lock ? " pick-group-locked" : ""}">
      <div class="pick-group-head" title="Свернуть / развернуть">
        <span class="pick-caret">▸</span>${esc(label)}
        <span class="pick-count">${g.items.length}</span>
        ${unmet ? `<span class="pick-count pick-count-unmet" title="Требования не выполнены">${unmet}</span>` : ""}
        ${lockHtml}
      </div>
      <div class="pick-group-body">${rows}</div></div>`;
  }).join("");

  // Гейтинг папок действует только у Талантов — только там и показываем
  // управление им (скрыть недоступное / разблокировать покупку).
  const gateControls = kind === "talent" ? `
    <div class="pick-top pick-top-gate">
      <label class="pick-hide-locked-label">
        <input type="checkbox" class="pick-hide-locked-cb"/> Скрывать недоступные
      </label>
      <button type="button" class="pick-force-unlock"
              title="Разблокирует покупку талантов из закрытых групп, даже если персонаж не подходит под условие">
        🔒 Разрешить покупку при несоответствии
      </button>
    </div>` : "";

  // Фильтры каталога Талантов: уровень, выполненные требования, цена.
  const filterControls = kind === "talent" ? `
    <div class="pick-top pick-filters">
      <span class="pick-seg" role="group" aria-label="Уровень таланта">${[0, 1, 2, 3].map(t =>
        `<button type="button" class="pick-tier-btn" data-tier="${t}" aria-pressed="${t === onlyTier}">${t || "Все уровни"}</button>`).join("")}</span>
      <button type="button" class="pick-tog" data-filter="req" aria-pressed="false">Требования выполнены</button>
      ${hasXP ? `<button type="button" class="pick-tog" data-filter="afford" aria-pressed="false" title="Скрыть то, на что не хватает опыта">По карману</button>` : ""}
      <span class="pick-found"></span>
    </div>` : "";

  const content = `<div class="wh-item-picker">
    <div class="pick-top">
      <input type="text" class="pick-search" placeholder="Поиск ${kindLabel}…"/>
      <button type="button" class="pick-custom" title="Создать свой ${kindLabel} с нуля">＋ Своё</button>
    </div>
    ${filterControls}
    ${gateControls}
    <div class="pick-list">${body || "<em>Пусто</em>"}</div>
  </div>`;

  new Dialog({
    title: kind === "trait" ? "Добавить черту" : (kind === "mutation" ? "Добавить мутацию / Дар" : "Добавить талант"),
    content,
    buttons: { close: { label: "Закрыть" } },
    default: "close",
    render: html => {
      centerPicker(html);
      // Скрыть недоступные группы / разблокировать покупку из них вопреки
      // условию — только пока диалог открыт, ничего не сохраняется.
      let hideLocked = false;
      let forceUnlock = false;
      // Своё с нуля — пустой предмет + открыть его лист.
      html.find(".pick-custom").on("click", async ev => {
        ev.preventDefault();
        const item = await Item.create({ name: kind === "trait" ? "Новая черта" : (kind === "mutation" ? "Новая мутация" : "Новый талант"), type: kind }, { parent: actor });
        item?.sheet?.render(true);
      });
      html.find(".pick-add").on("click", async ev => {
        ev.preventDefault(); ev.stopPropagation();
        const d = docs.find(x => x.id === ev.currentTarget.dataset.id);
        if (!d) return;
        const dFolder = d.folder;
        const lock = (dFolder ? talentGroupLock(actor, kind, dFolder.folder?.name || "", dFolder.name) : null)
          || talentRowLock(actor, kind, d.name);
        if (lock && !forceUnlock) return ui.notifications.warn(`Недоступно: ${lock}`);
        const obj = d.toObject();
        if (kind === "talent" && hasXP) {
          // Авто-цена по склонностям; помечаем как купленный (учитывается в Опыте).
          obj.system = obj.system || {};
          const dyn = dynamicAptKind(d.name);
          if (isMinionTalent(d)) {
            // «Миньон Хаоса» — один Талант на двадцать разных слуг (стр. 111):
            // группа и сила спрашиваются до оплаты, потому что от них зависит
            // уровень Таланта, а значит и цена.
            const pick = await promptMinionSlot(actor, d);
            if (!pick) return;                       // отмена — ничего не покупаем
            applyMinionSlot(obj, pick);
            // Склонности — не статичная запись пака, а через aptSource
            // (Характеристика выбранной группы, см. applyMinionSlot):
            // тот же resolveTalentAptitudes, что у Mastery/Beyond Human.
            const minionApts = resolveTalentAptitudes(d.name, d.system.aptitudes || [], obj.system.aptSource);
            obj.system.cost = talentCostXP(pick.talentTier, minionApts, charApts,
              talentCategory(actor, d.name, d.folder),
              { name: d.name, patron: actor.system.patronGod, actor, specialization: d.system.specialization });
          } else if (dyn) {
            // Mastery / Beyond Human: сначала выбор привязки (стр. 62), затем
            // цена по склонностям выбранной Характеристики/Навыка (стр. 23-24).
            const pick = await promptDynamicAptTalent(actor, d, dyn, charApts);
            if (!pick) return;                       // отмена — ничего не покупаем
            // Требование («Характеристика 70», «Навык+30») — вопрос, а не запрет,
            // как и нехватка опыта (стр. 23): ГМ мог разрешить исключение.
            if (pick.unmet) {
              const ok = await foundry.applications.api.DialogV2.confirm({
                window: { title: `${d.name}: требование не выполнено` },
                content: `<p>Для «${esc(pick.label)}» не хватает: ${esc(pick.unmet)}. Всё равно купить?</p>`,
                yes: { label: "Да" },
                no: { label: "Нет", default: true },
                rejectClose: false
              });
              if (ok !== true) return;
            }
            obj.system.specialization = pick.label;
            obj.system.aptitudes      = pick.apts;   // фиксируем на предмете
            obj.system.aptSource      = pick.key;    // ключ Х-ки/навыка для пересчёта
            obj.system.cost           = pick.cost;
          } else if (arsenalSpecKind(d.name)) {
            // Weapon Training / Melee Training (стр. 62): у шаблона в
            // specialization лежат ВСЕ варианты через запятую — без выбора
            // это скопировалось бы как есть, и module/rules/weapon-training.mjs
            // не смог бы сравнить его с категорией конкретного оружия.
            const category = await promptArsenalSpec(d, arsenalSpecKind(d.name));
            if (!category) return;                   // отмена — ничего не покупаем
            obj.system.specialization = category;
            obj.system.cost = talentCostXP(d.system.tier, d.system.aptitudes || [], charApts,
              talentCategory(actor, d.name, d.folder),
              { name: d.name, patron: actor.system.patronGod, actor, specialization: d.system.specialization });
          } else if (itemIs(d, "talent", CAP_TWO_WEAPON, "Two Weapon Wielder")) {
            // «Два Оружия» (стр. 62, wdbc-3jlm): Талант берётся отдельно на
            // рукопашную и на стрелковую руку — пара клинков требует одной
            // стороны, пара пистолетов другой, клинок с пистолетом обеих.
            // Без выбора на лист уехал бы перечень «Melee, Ranged» целиком, и
            // окно атаки не могло бы сказать, какой стороны не хватает.
            const side = await promptSpecChoice(d, Object.values(SPEC_LABELS));
            if (!side) return;                       // отмена — ничего не покупаем
            obj.system.specialization = side;
            obj.system.cost = talentCostXP(d.system.tier, d.system.aptitudes || [], charApts,
              talentCategory(actor, d.name, d.folder),
              { name: d.name, patron: actor.system.patronGod, actor, specialization: d.system.specialization });
          } else if (itemIs(d, "talent", "weaponsmith.core.litanyOfCleaning", "Litany of Cleaning")) {
            // Литания Чистки (стр. 62, Sahara 3-9d40): тип оружия выбирается при покупке — без выбора на лист
            // уехал бы весь список, и метка «чищено» не знала бы, какого типа оружие получает +1 Надёжность.
            const type = await promptSpecChoice(d, LITANY_SPEC_OPTIONS);
            if (!type) return;                       // отмена — ничего не покупаем
            obj.system.specialization = type;
            obj.system.cost = talentCostXP(d.system.tier, d.system.aptitudes || [], charApts,
              talentCategory(actor, d.name, d.folder),
              { name: d.name, patron: actor.system.patronGod, actor, specialization: d.system.specialization });
          } else if (isCannonFodder(d)) {
            // «Пушечное Мясо» (стр. 113, Sahara 3-cross-actor): Талант на
            // хозяине, штраф у конкретного слуги — кого, спрашиваем до оплаты.
            const pick = await promptCannonFodderMinion(actor, d);
            if (!pick) return;                       // отмена — ничего не покупаем
            applyCannonFodderPick(obj, pick);
            obj.system.cost = talentCostXP(d.system.tier, d.system.aptitudes || [], charApts,
              talentCategory(actor, d.name, d.folder),
              { name: d.name, patron: actor.system.patronGod, actor, specialization: d.system.specialization });
          } else {
            obj.system.cost = talentCostXP(d.system.tier, d.system.aptitudes || [], charApts,
              talentCategory(actor, d.name, d.folder),
              { name: d.name, patron: actor.system.patronGod, actor, specialization: d.system.specialization });
          }
          obj.system.purchased = true;
        }
        // Многократный Талант (system.hasRating — Enemy, стр. 62, и подобные),
        // уже лежащий на листе, не задваивается второй копией: ранг существующего
        // предмета поднимается на 1. Остальные Таланты, Черты и Мутации — как раньше.
        // Нехватка опыта — вопрос, а не запрет (стр. 23, rules/xp-shortfall.mjs).
        if (kind === "talent" && hasXP && !(await confirmXpSpend(actor, obj.system?.cost, d.name))) return;
        const { ranked, rating } = await createOrRankTalent(actor, obj);
        const verb = ranked ? `Ранг поднят до ${rating}` : "Куплено";
        ui.notifications.info(kind === "talent" && obj.system?.cost
          ? `${verb}: ${d.name} (−${obj.system.cost} XP)` : `${ranked ? `Ранг поднят до ${rating}` : "Добавлено"}: ${d.name}`);
        $(ev.currentTarget).closest(".pick-row").addClass("just-added");
      });
      const toggle = row => {
        const desc = row.querySelector(".pick-desc");
        const exp  = row.querySelector(".pick-exp");
        const open = desc.style.display !== "none";
        desc.style.display = open ? "none" : "block";
        exp.textContent = open ? "▸" : "▾";
      };
      html.find(".pick-exp").on("click", ev => { ev.preventDefault(); toggle(ev.currentTarget.closest(".pick-row")); });
      html.find(".pick-name").on("click", ev => toggle(ev.currentTarget.closest(".pick-row")));

      // Категории свёрнуты по умолчанию — раскрываются кликом по заголовку.
      html.find(".pick-group-head").on("click", ev => {
        const grp = ev.currentTarget.closest(".pick-group");
        const collapsed = grp.classList.toggle("pick-collapsed");
        const caret = grp.querySelector(".pick-caret");
        if (caret) caret.textContent = collapsed ? "▸" : "▾";
      });

      // Видимость групп: скрытые по поиску (нет совпадений) ИЛИ, если включён
      // чекбокс «Скрывать недоступные», заблокированные по условию листа.
      const filters = { tier: onlyTier, req: false, afford: false };
      const applyGroupVisibility = () => {
        // Под фильтром список короткий: раскрываем его, как и при поиске.
        const q = html.find(".pick-search").val().toLowerCase().trim() || filters.tier || filters.req || filters.afford;
        html.find(".pick-group").each((_, gr) => {
          if (hideLocked && gr.classList.contains("pick-group-locked")) { gr.style.display = "none"; return; }
          const hits = gr.querySelectorAll(".pick-row:not(.pick-hidden)").length;
          gr.style.display = hits ? "" : "none";
          // При поиске раскрываем найденное, при пустой строке — снова свернуть.
          gr.classList.toggle("pick-collapsed", !q);
          const caret = gr.querySelector(".pick-caret");
          if (caret) caret.textContent = q ? "▾" : "▸";
        });
      };

      const applyRowFilters = () => {
        const q  = html.find(".pick-search").val().toLowerCase().trim();
        const xp = Number(actor.system.experience?.current) || 0;
        let found = 0, all = 0;
        html.find(".pick-row").each((_, r) => {
          const hide = !pickRowMatches(r.dataset, { ...filters, q, xp });
          r.classList.toggle("pick-hidden", hide);
          all += 1; if (!hide) found += 1;
        });
        html.find(".pick-found").text(found === all ? `всего ${all}` : `${found} из ${all}`);
        applyGroupVisibility();
      };
      html.find(".pick-search").on("input", applyRowFilters);
      html.find(".pick-tier-btn").on("click", ev => {
        ev.preventDefault();
        filters.tier = Number(ev.currentTarget.dataset.tier);
        html.find(".pick-tier-btn").each((_, b) => { b.setAttribute("aria-pressed", String(Number(b.dataset.tier) === filters.tier)); });
        applyRowFilters();
      });
      html.find(".pick-tog").on("click", ev => {
        ev.preventDefault();
        const btn = ev.currentTarget, key = btn.dataset.filter;
        filters[key] = !filters[key];
        btn.setAttribute("aria-pressed", String(filters[key]));
        applyRowFilters();
      });
      if (kind === "talent") applyRowFilters();

      html.find(".pick-hide-locked-cb").on("change", ev => {
        hideLocked = ev.currentTarget.checked;
        applyGroupVisibility();
      });

      // Разрешить покупку из закрытых групп вопреки условию — снимает
      // disabled и меняет 🔒 на ＋ у всех уже отрисованных «недоступных» кнопок.
      html.find(".pick-force-unlock").on("click", ev => {
        ev.preventDefault();
        forceUnlock = !forceUnlock;
        const btn = ev.currentTarget;
        btn.classList.toggle("on", forceUnlock);
        btn.textContent = forceUnlock ? "🔓 Покупка разрешена вопреки условию" : "🔒 Разрешить покупку при несоответствии";
        html.find(".pick-row-locked .pick-add").each((_, b) => {
          b.disabled = !forceUnlock;
          b.textContent = forceUnlock ? "＋" : "🔒";
          if (forceUnlock) b.title = `Доступно вопреки условию: ${b.title}`;
          else b.title = b.title.replace(/^Доступно вопреки условию: /, "");
        });
      });
    }
  }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-item-picker-dialog"], ...pickerPos(580, 660) }).render(true);
}

/**
 * Подключает окно выбора Талантов/Черт к листу, которому нужен тот же пикер,
 * но не нужен весь лист персонажа.
 */
export function attachItemPicker(SheetClass) {
  if (!SheetClass.prototype._openItemPicker) {
    SheetClass.prototype._openItemPicker = function(kind, options) {
      return openItemPicker(this.actor, kind, options);
    };
  }
}
