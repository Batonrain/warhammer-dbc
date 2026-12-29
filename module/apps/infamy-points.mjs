// module/apps/infamy-points.mjs
// ════════════════════════════════════════════════════════════════════════
//  Очки Бесчестия (корбук 438) — общий движок для Демон-Принца и Хаоситов.
//  Пул хранится там, где укажет лист:
//    • Демон-Принц — system.dp.ip (макс = Inf.b), полоса со своим счётчиком;
//    • Хаосит — system.fate.value (это же поле «Очки Бесчестья» в шапке),
//      счётчик в полосе скрыт (showCounter=false), пул виден в шапке.
//  Способности открываются по Порче (Cor); Покровительство Бога даёт
//  преимущество/недостаток и особую кнопку-трату.
// ════════════════════════════════════════════════════════════════════════

import { DP_INFAMY_ABILITIES, DP_PATRON_ABILITIES, DP_PATRONAGE, DP_GODS_MAP } from "../constants/demon-prince.mjs";
import { esc } from "../helpers/utils.mjs";
import { conditionRemoveFields, fatigueChangeFields, announceFatigueChange } from "../sheets/tabs/conditions.mjs";
import { tempInfamyInfo, tempInfamyAmount, spendTempInfamy } from "../rules/temp-infamy.mjs";
import { chaosPatronMeta } from "../constants/chaos-patron.mjs";
import { inPariahVoid, supernaturalHealAllowed, PARIAH_SCAR_FLAG } from "../rules/null-zones.mjs";
import { cruelSunBlocksFate } from "../rules/cruel-sun.mjs";
import { hasHeirloomCurse } from "../rules/cursed-heirloom.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { infamyBoostNotes } from "../rules/infamy-fail-success.mjs";
import { focusedWrathBarNote } from "../rules/focused-wrath.mjs";
// Взаимный импорт с knowledge-of-ages.mjs (тот берёт changeActorInfamy):
// обе стороны зовут друг друга только внутри функций, не при загрузке.
import { knowledgeOfAgesButtonHtml } from "./knowledge-of-ages.mjs";
import { resourcePoolDefs, infamyResourceOptions } from "../rules/resource-pools.mjs";
import { actorRoundKey, chooseInfamyPayment, spendResource } from "./resource-pools.mjs";
import { trophyInfamyOption, trophyUpdate, trophyValue, trophyMax } from "../rules/trophy-points.mjs";
import { rollModeData } from "../helpers/test-card.mjs";

/**
 * Текущие Очки Бесчестия актора — тот же путь, что и лист (actor-sheet.mjs
 * `_infamyPath`/demon-prince-sheet.mjs override), но по типу актора, а не по
 * классу листа: нужен местам, у которых листа нет. Тест Страха его НЕ берёт:
 * там нужна характеристика Inf (пороги 20+…80+), см. sheets/tabs/disorders.mjs
 * ::fearDialogDefaults.
 */
export function actorInfamyValue(actor) {
  const raw = actor?.type === "demonPrince"
    ? actor?.system?.dp?.ip
    : actor?.system?.fate?.value;
  return Math.max(0, Number(raw) || 0);
}

/**
 * Максимум пула Очков Бесчестия — тот же геттер, что actor-sheet.mjs
 * `_infamyMax`/demon-prince-sheet.mjs/hud.mjs: у Демон-Принца и Хаосита
 * (alignment "heretic") это Inf.b, СЧИТАЕТСЯ, а не читается из
 * system.fate.max. У всех прочих system.fate.max — их собственная Судьба
 * (ручное число персонажа), и это разные вещи не по ошибке: комментарий у
 * actor-sheet.mjs::_infamyMax прямо называет расхождение с fate.max багом,
 * а не альтернативной механикой. Нужен местам, которые считают пул не через
 * лист (wdbc-k1hc — game-session.mjs::refillFatePools).
 */
export function actorInfamyMax(actor) {
  // «Рядовые противники, даже имеющие свое Бесчестие, лишены этой способности».
  if (actor?.system?.rankAndFile) return 0;
  if (actor?.type === "demonPrince")
    return Math.max(0, Number(actor?.system?.characteristics?.inf?.bonus) || 0);
  if (actor?.system?.alignment === "heretic")
    return infamyMaxWithMod(actor?.system?.characteristics?.inf?.bonus, actor?.system?.infamyMaxMod);
  return Math.max(0, Number(actor?.system?.fate?.max) || 0);
}

/**
 * Максимум для полосы «ОЧКИ БЕСЧЕСТИЯ» листа персонажа (actor-sheet.mjs
 * ::_infamyMax): лист показывает её от Inf.b при любом мировоззрении, поэтому
 * без ветки fate.max; сдвиг субрасы — только у Хаосита, как в actorInfamyMax.
 */
export function actorInfamyMaxForSheet(actor) {
  if (actor?.system?.rankAndFile) return 0;
  const mod = actor?.system?.alignment === "heretic" ? actor?.system?.infamyMaxMod : 0;
  return infamyMaxWithMod(actor?.system?.characteristics?.inf?.bonus, mod);
}

/**
 * Inf.b со сдвигом субрасы (system.infamyMaxMod): Наследник «увеличивает
 * максимум на 1»; Затупленный «уменьшает на 1 [2/3/4] до минимума в 1» —
 * понижение не опускает ниже 1, но и не поднимает до 1 тот максимум, что и
 * так был 0.
 */
export function infamyMaxWithMod(infBonus, mod) {
  const base = Math.max(0, Number(infBonus) || 0);
  const m = Number(mod) || 0;
  if (m >= 0) return base + m;
  return Math.max(Math.min(base, 1), base + m);
}

// Контекст для общего партиала infamy-strip.hbs.
export function infamyContext(actor, godKey, { ip, ipMax, showCounter = true }) {
  // Сохранённое значение может превышать новый максимум (Inf.b упал, старые
  // миры со времён fate.max): changeInfamy клампит только при изменении,
  // а отрисовка — здесь, иначе полоса и пипсы показывают 5/3.
  ip = Math.max(0, Math.min(Number(ip) || 0, ipMax));
  const cor = actor.system.corruption?.value ?? 0;
  const patron = DP_PATRONAGE[godKey] || DP_PATRONAGE.undivided;
  const ipAbilities = DP_INFAMY_ABILITIES.map(a => {
    const threshold = (a.key === "success" && Number.isFinite(patron.successCorThreshold)) ? patron.successCorThreshold : a.cor;
    const dis = a.disGod === godKey;
    return { ...a, available: cor >= threshold && !dis,
      reason: dis ? "недоступно Богу" : (cor < threshold ? `нужно Cor ${threshold}` : "") };
  });
  return {
    ip, ipMax, cor, showCounter,
    ipPips: Array.from({ length: Math.max(ipMax, 1) }, (_, i) => i < ip),
    ipAbilities,
    patronAbility: DP_PATRON_ABILITIES[godKey] || null,
    patronage: DP_PATRONAGE[godKey] || DP_PATRONAGE.undivided,
    // Временные Очки Бесчестия (Voice of God и т.п., module/rules/temp-infamy.mjs) —
    // отдельная валюта поверх обычного пула, тратится первой (см. spendInfamy).
    tempInfamy: tempInfamyInfo(actor)
  };
}

/**
 * Где лежит пул Очков Бесчестия этого актора. Тот же выбор, что делают
 * actor-sheet.mjs::_infamyPath и demon-prince-sheet.mjs, — но по типу актора,
 * а не по классу листа: нужен местам без листа (скрипты предметов).
 */
export function actorInfamyPath(actor) {
  return actor?.type === "demonPrince" ? "system.dp.ip" : "system.fate.value";
}

/**
 * Начислить/списать Очки Бесчестия, не зная, где у этого актора пул и какой у
 * него потолок (wdbc-0b2). До этой функции скрипты предметов писали прямо в
 * system.fate.value — у Демон-Принца это поле схема содержит, но лист не
 * показывает, и начисление уходило в никуда.
 *
 * @returns {Promise<{before:number, after:number, max:number, changed:boolean}>}
 */
export async function changeActorInfamy(actor, delta, { refund = false } = {}) {
  const max    = actorInfamyMax(actor);
  const before = actorInfamyValue(actor);
  // Потолок не срезает накопленное сверх максимума (QA 26.12); возврат потраченного Очка
  // (refund: отмена траты, Двойная Судьба, Штиль…) потолком не ограничен вовсе.
  const cap    = refund ? Infinity : Math.max(max, before);
  const after  = Math.max(0, Math.min(cap, before + (Number(delta) || 0)));
  if (after !== before) await actor.update({ [actorInfamyPath(actor)]: after });
  return { before, after, max, changed: after !== before };
}

export async function changeInfamy(actor, ipFullPath, ipMax, delta) {
  const cur = Math.max(0, Number(foundry.utils.getProperty(actor, ipFullPath)) || 0);
  await actor.update({ [ipFullPath]: Math.max(0, Math.min(ipMax, cur + delta)) });
}

/**
 * Общая точка любого обычного списания пула Бесчестия/Судьбы/Боли (wdbc-e728):
 * сперва уходит временный запас (module/rules/temp-infamy.mjs — Voice of God
 * и т.п.), и только при его нехватке — обычный пул по poolFullPath
 * (system.fate.value везде, кроме Демон-Принца — system.dp.ip). Списание
 * временного запаса выполняется здесь же (actor.setFlag/unsetFlag); обычный
 * пул только СЧИТАЕТСЯ — запись делает вызывающий код вместе с остальными
 * полями своего update().
 * @returns {{tempSpent:number, poolSpent:number, poolValue:number, tempSource:string, tempRestriction:string}}
 *   poolValue — новое значение обычного пула после вычета poolSpent.
 */
export async function spendFromInfamyPool(actor, amount, poolFullPath, opts = {}) {
  const res = await spendFromInfamyPoolRaw(actor, amount, poolFullPath, opts);
  if (!res || opts.forced || !hasHeirloomCurse(actor, "illFate")) return res;
  // Проклятое Наследство «Злой Рок» (Арсенал стр. 62): d10 при каждой трате, на 1 — Очко ушло без эффекта.
  const roll = await new Roll("1d10").evaluate();
  if (roll.total !== 1) return res;
  if (res.poolSpent) await actor.update({ [poolFullPath]: res.poolValue });
  await ChatMessage.create(rollModeData({ speaker: ChatMessage.getSpeaker?.({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-outcome"><span class="roll-failure">Злой Рок (Проклятое Наследство): d10 = 1 — ${esc(actor.name)} тратит Очко без всякого эффекта.</span></div></div>`,
    rolls: [roll] }));
  return null;
}

async function spendFromInfamyPoolRaw(actor, amount, poolFullPath, { forced = false, corThreshold = 0, test = null } = {}) {
  // Пустота Парии (rules/null-zones.mjs): «не могут использовать Очки
  // Бесчестия или Очки Судьбы». null — трата не состоялась, вызывающий
  // прерывает действие. forced — принудительная потеря (штраф), не трата.
  if (!forced && inPariahVoid(actor)) {
    ui.notifications?.warn("В Пустоте Парии нельзя тратить Очки Бесчестия/Судьбы.");
    return null;
  }
  // Жестокое Солнце (core стр. 243): верящие в Императора, видящие его, «не могут использовать Очки Судьбы».
  if (!forced && cruelSunBlocksFate(actor)) {
    ui.notifications?.warn(`${actor.name}: под Жестоким Солнцем нельзя тратить Очки Судьбы.`);
    return null;
  }
  amount = Math.max(0, Number(amount) || 0);
  const cur = Math.max(0, Number(foundry.utils.getProperty(actor, poolFullPath)) || 0);
  const haveTemp = tempInfamyAmount(actor);
  const tempSpent = Math.min(haveTemp, amount);
  // Пул ресурса архетипа «как Очки Бесчестия» (Жажда Вампира, Очки Мести
  // Ревенанта — rules/resource-pools.mjs): после временного запаса игрок
  // выбирает, чем платить. Выбор — ДО любого списания: отказ ничего не тратит.
  const rest = amount - tempSpent;
  // test — тест карточки, за который платят (rules/trophy-points.mjs::infamyTestContext):
  // Очки Трофеев Мастера Казней идут «как Бесчестие» только в тестах выслеживания,
  // преследования и боя (Sahara task-0b3a); трата с полосы теста не несёт.
  const trophyOpt = !forced && rest > 0 && trophyValue(actor) >= rest ? trophyInfamyOption(actor, test) : null;
  if (!forced && rest > 0 && (infamyResourcePossible(actor) || trophyOpt)) {
    const options = [...infamyResourceOptions(actor, { roundKey: actorRoundKey(actor), corThreshold, test })
      .filter(d => rest <= 1 || d.asInfamyCap <= 0 || d.asInfamyCap >= rest), ...(trophyOpt ? [trophyOpt] : [])];
    if (options.length) {
      const choice = await chooseInfamyPayment(actor, options, { regularAvailable: cur >= rest });
      if (!choice) return null;
      if (choice === "trophy") {
        const patch = trophyUpdate(actor, -rest);
        if (!patch) return null;
        await actor.update(patch);
        const tempInfo = tempSpent > 0 ? tempInfamyInfo(actor) : null;
        if (tempSpent > 0) await spendTempInfamy(actor, tempSpent);
        return { tempSpent, poolSpent: 0, poolValue: cur,
          tempSource: tempInfo?.source ?? "", tempRestriction: tempInfo?.restriction ?? "",
          resourceSpent: { key: "trophy", amount: rest, label: trophyOpt.label, after: trophyValue(actor), max: trophyMax(actor), corCap: null } };
      }
      if (choice !== "infamy") {
        const res = await spendResource(actor, choice, rest, { asInfamy: true, silent: true });
        if (!res) return null;
        const tempInfo = tempSpent > 0 ? tempInfamyInfo(actor) : null;
        if (tempSpent > 0) await spendTempInfamy(actor, tempSpent);
        const def = options.find(d => d.key === choice);
        return { tempSpent, poolSpent: 0, poolValue: cur,
          tempSource: tempInfo?.source ?? "", tempRestriction: tempInfo?.restriction ?? "",
          resourceSpent: { key: choice, amount: rest, label: res.label, after: res.after, max: res.max,
            corCap: def?.asInfamyCor ?? null } };
      }
    }
  }
  // Пулы ресурса не подошли (порог Порчи выше asInfamyCor, потолок asInfamyCap,
  // Месть не на атаку) — платить обычным пулом, а его не хватает: отказ,
  // а не бесплатная трата с poolValue = max(0, …).
  if (!forced && cur < rest) {
    ui.notifications?.warn("Не хватает Очков Бесчестия.");
    return null;
  }
  // Источник временного Очка — ДО списания: последнее списанное снимает флаг
  // целиком, а возврату Очка (Знания Веков, apps/knowledge-of-ages.mjs) нужно
  // вернуть его с тем же источником — по нему запас и сгорает.
  const tempInfo = tempSpent > 0 ? tempInfamyInfo(actor) : null;
  if (tempSpent > 0) await spendTempInfamy(actor, tempSpent);
  const poolSpent = amount - tempSpent;
  return { tempSpent, poolSpent, poolValue: Math.max(0, cur - poolSpent),
    tempSource: tempInfo?.source ?? "", tempRestriction: tempInfo?.restriction ?? "" };
}

/** num — итог траты («+4»): в чате он стоит крупно в шапке карточки (helpers/chat-receipt.mjs). */
function ipCard(meta, title, lines, num = "") {
  const sig = meta.sigil
    ? `<span class="wh-dp-card-sigil" style="-webkit-mask:url('${meta.sigil}') center/contain no-repeat;mask:url('${meta.sigil}') center/contain no-repeat"></span>`
    : "";
  return `<div class="wh-dp-card" style="--gc:${meta.gc};--gc2:${meta.gc2};"${num ? ` data-num="${num}"` : ""}>
      <div class="wh-dp-card-h">${sig}${title}</div>
      ${lines.map(l => `<div class="wh-dp-card-r">${l}</div>`).join("")}
    </div>`;
}

export async function restoreInfamy(actor, ipFullPath, ipMax, meta) {
  await actor.update({ [ipFullPath]: ipMax });
  const rollMode = game.settings.get("core", "rollMode");
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: ipCard(meta, `⚜ Очки Бесчестия восстановлены — ${esc(actor.name)}`,
      [`Пул полон: <b>${ipMax}</b> Очков Бесчестия.`])
  }, rollMode));
}

// Особые траты Покровительства живут не на полосе, а там, где срабатывают.
const PATRON_CONTEXT_HINTS = {
  khorneHatred: "Атака Ненависти: отметьте её в окне атаки перед броском WS/BS — Очко потратится вместе с атакой.",
  slaaneshCrit: "Сладкое Страдание: кнопка появляется на карточке Критического Эффекта — Очко потратится при нажатии."
};

/**
 * Контекст траты «на атаку» без карточки теста (Таланты атаки: Смертельный Удар,
 * Верный Выстрел, Око Мщения, Атака Ненависти…): только с ним пул «только на атаку»
 * (Месть, rules/resource-pools.mjs::infamyResourceOptions) предлагается к оплате.
 */
export const INFAMY_ATTACK_TEST = Object.freeze({ skill: "", group: "", attack: true });

/** Есть ли у актора пул ресурса, который тратится как Очки Бесчестия (без Foundry-вызовов). */
export function infamyResourcePossible(actor) {
  for (const d of resourcePoolDefs(actor).values()) if (d.asInfamy) return true;
  return false;
}

/**
 * Можно ли сейчас заплатить 1 очком пула ресурса вместо Очка Бесчестия.
 * `test` — тест карточки (Очки Трофеев — только за подходящий тест).
 */
export function infamyResourceAvailable(actor, { corThreshold = 0, test = null } = {}) {
  if (trophyInfamyOption(actor, test)) return true;
  if (!infamyResourcePossible(actor)) return false;
  return infamyResourceOptions(actor, { roundKey: actorRoundKey(actor), corThreshold, test }).length > 0;
}

/** Есть ли чем платить за способность: обычный пул, временный запас или пул ресурса «как Бесчестие». */
export function actorHasInfamyPoint(actor, { test = null } = {}) {
  return actorInfamyValue(actor) >= 1 || tempInfamyAmount(actor) >= 1 || infamyResourceAvailable(actor, { test });
}

/** Платит одно Очко Бесчестия общей точкой пула (учитывает временные Очки и Пустоту Парии). */
export async function spendInfamyPoint(actor, what) {
  if (!actorHasInfamyPoint(actor)) {
    ui.notifications?.warn(`Нет Очка Бесчестия — ${what} не активирован.`);
    return false;
  }
  const path = actorInfamyPath(actor);
  const spend = await spendFromInfamyPool(actor, 1, path);
  if (!spend) return false;
  if (spend.poolSpent) await actor.update({ [path]: spend.poolValue });
  return true;
}

/**
 * Потратить Очко на способность Покровительства из её момента (окно атаки,
 * карточка урона). Пул и потолок — те же, что у листа и полосы.
 * @returns {Promise<boolean>} true — Очко потрачено
 */
/**
 * Потратить Очко на обычную способность полосы (не Покровительства) из меню карточки теста: те же пороги
 * Порчи, пул и карточка траты, что у кнопки на полосе, но момент — карточка уже брошенного теста.
 * @param {object} [out] приёмник результата (out.successBonus для «Успеха»)
 * @returns {Promise<boolean>} true — Очко потрачено
 */
export async function spendInfamyAbility(actor, key, out = null, { test = null } = {}) {
  const godKey = actor?.system?.patronGod || "undivided";
  const p = chaosPatronMeta(godKey);
  return (await spendInfamy(actor, key, {
    godKey, ipFullPath: actorInfamyPath(actor), ipMax: actorInfamyMax(actor),
    meta: { gc: p.color, gc2: p.gc2, sigil: p.sigil }, contextual: true, out, test
  })) === true;
}

export async function spendPatronAbility(actor, key, { test = null } = {}) {
  const godKey = actor?.system?.patronGod || "undivided";
  const p = chaosPatronMeta(godKey);
  return (await spendInfamy(actor, key, {
    godKey, ipFullPath: actorInfamyPath(actor), ipMax: actorInfamyMax(actor),
    meta: { gc: p.color, gc2: p.gc2, sigil: p.sigil }, contextual: true, test
  })) === true;
}

/**
 * Бесплатная трата способности Очка Бесчестия (Ключевые Силы, пачка I1): та же способность и та же
 * карточка, что у обычной траты с полосы, но Очко не списывается. Раз в Раунд следит вызывающий.
 * @param {object} [out] приёмник результата (out.successBonus для «Успеха»)
 * @returns {Promise<boolean>} true — способность применена
 */
export async function spendFreeInfamyAbility(actor, key, out = null) {
  const godKey = actor?.system?.patronGod || "undivided";
  const p = chaosPatronMeta(godKey);
  return (await spendInfamy(actor, key, {
    godKey, ipFullPath: actorInfamyPath(actor), ipMax: actorInfamyMax(actor),
    meta: { gc: p.color, gc2: p.gc2, sigil: p.sigil }, contextual: true, free: true, out
  })) === true;
}

// Трата Очка Бесчестия на способность (корбук 438).
// free: Очко не списывается (Ключевые Силы, Талант Псайканы — раз в Раунд бесплатное Очко
// для теста СВОЕЙ манифестации, пачка I1): всё остальное — пороги Порчи, запрет Покровительства — как обычно.
// out — необязательный приёмник результата: out.successBonus — сколько Успехов дала трата «Успех»
// (1, либо бросок «Вспышки Гения» Тзинча), нужно меню карточки теста (apps/infamy-success.mjs).
export async function spendInfamy(actor, key, { godKey, ipFullPath, ipMax, meta, contextual = false, free = false, out = null, test = null }) {
  // Атака Ненависти и Сладкое Страдание срабатывают в своём моменте: до броска
  // атаки (окно атаки) и на карточке Критического Эффекта. Кнопка на полосе
  // тратила бы Очко впустую — вместо этого подсказываем, где способность живёт.
  if (!contextual && PATRON_CONTEXT_HINTS[key]) {
    ui.notifications.info(PATRON_CONTEXT_HINTS[key]);
    return false;
  }
  const s = actor.system;
  let cor = s.corruption?.value ?? 0;
  const patron = DP_PATRONAGE[godKey] || DP_PATRONAGE.undivided;
  const ip = Math.max(0, Math.min(ipMax, Number(foundry.utils.getProperty(actor, ipFullPath)) || 0));
  if (free && inPariahVoid(actor)) return ui.notifications.warn("В Пустоте Парии нельзя тратить Очки Бесчестия/Судьбы.");

  let ability = DP_INFAMY_ABILITIES.find(a => a.key === key);
  if (!ability && DP_PATRON_ABILITIES[godKey]?.key === key) ability = DP_PATRON_ABILITIES[godKey];
  if (!ability) return;
  if (ability.disGod === godKey) return ui.notifications.warn(`«${ability.label}» недоступно при этом Покровительстве.`);
  const threshold = (ability.key === "success" && Number.isFinite(patron.successCorThreshold)) ? patron.successCorThreshold : (ability.cor ?? 0);
  if (cor < threshold) return ui.notifications.warn(`«${ability.label}»: нужно Порчи ≥ ${threshold} (сейчас ${cor}).`);
  // Порог Порчи — и в проверке «есть чем платить»: пул с asInfamyCor ниже
  // порога этой способностью не оплачивается (spendFromInfamyPool отсечёт).
  if (!free && ip < 1 && tempInfamyAmount(actor) < 1 && !infamyResourceAvailable(actor, { corThreshold: threshold, test }))
    return ui.notifications.warn("Нет Очков Бесчестия. Восстановите их в конце сессии.");

  // Скорость (core-10 п.4) — только в бою: вне его Инициативу ставить некуда, Очко не тратим.
  if (key === "speed" && !game.combat?.combatants?.find?.(c => c.actor === actor || c.actor?.uuid === actor.uuid))
    return ui.notifications.warn("«Скорость»: персонажа нет в текущем бою — Инициативу менять некуда.");
  // Деревенант (rules/ammo-hit.mjs): «даже тратой Очков Бесчестия или Судьбы» — Исцеление не продаётся, Очко цело.
  if (key === "heal") {
    const { NO_HEAL_FLAG, markActive } = await import("../rules/ammo-hit.mjs");
    if (markActive(actor.getFlag?.("warhammer-dbc", NO_HEAL_FLAG), { combatId: game.combat?.started ? game.combat.id : null, round: game.combat?.round ?? 0, worldTime: game.time?.worldTime ?? 0 }))
      return ui.notifications.warn(`${actor.name}: Деревенант — Раны не восстанавливаются, «Исцеление» сейчас невозможно.`);
    // Все недостающие Раны — касание Парии: лечить даром нечего, Очко цело (аудит 20).
    const pre = supernaturalHealAllowed(s, actor.getFlag?.("warhammer-dbc", PARIAH_SCAR_FLAG), Infinity);
    if (pre.allowed === 0 && pre.blocked > 0)
      return ui.notifications.warn(`${actor.name}: все недостающие Раны — от касания Парии, «Исцеление» их не лечит.`);
  }
  const spend = free
    ? { tempSpent: 0, poolSpent: 0, poolValue: ip, tempSource: "", tempRestriction: "" }
    : await spendFromInfamyPool(actor, 1, ipFullPath, { corThreshold: threshold, test });
  if (!spend) return;
  const upd = free ? {} : { [ipFullPath]: spend.poolValue };
  const lines = [];
  // Заплачено пулом ресурса (Жажда): «считает при этом свою Cor 0-19» —
  // ступени Исцеления и Вспышки Гения ниже читают сниженную Порчу.
  if (spend.resourceSpent) {
    lines.push(`Заплачено: 1 из пула «${esc(spend.resourceSpent.label)}» (осталось ${spend.resourceSpent.after} / ${spend.resourceSpent.max}).`);
    if (spend.resourceSpent.corCap != null && cor > spend.resourceSpent.corCap) {
      cor = spend.resourceSpent.corCap;
      lines.push(`Порча для этой траты считается ${cor}.`);
    }
  }
  const rolls = [];
  let num = "";

  let fatRes = null;
  if (key === "surge") {
    // Единый путь смены Усталости (wdbc-x1nz.2.95): обнуление выводит из
    // обморока от Усталости и гасит его таймер (карточка — после update).
    fatRes = fatigueChangeFields(actor, 0);
    Object.assign(upd, fatRes.fields);
    lines.push("Прилив Сил: вся Усталость снята.");
  } else if (key === "heal") {
    if (patron.healBlockedByBleeding && s.conditions?.bleeding)
      return ui.notifications.warn(`${DP_GODS_MAP[godKey]?.label || "Покровитель"}: «Исцеление» недоступно при Кровотечении.`);
    let dice, base = 0, clearNeg = false, maxHeal;
    if (cor >= 60)      { dice = "1d10"; clearNeg = true; maxHeal = 10; }
    else if (cor >= 20) { dice = "1d5";  base = 1; clearNeg = true; maxHeal = 6; }
    else                { dice = "1d5";  maxHeal = 5; }
    let healed;
    if (patron.healFlat) { healed = maxHeal; lines.push(`Живучесть ${DP_GODS_MAP[godKey]?.gen || "Покровителя"}: максимум без броска.`); }
    else { const r = await new Roll(dice).evaluate(); rolls.push(r); healed = r.total + base; }
    if (patron.healPenalty) healed = Math.max(1, healed - patron.healPenalty);
    const val = Number(s.wounds?.value) || 0, wmax = Number(s.wounds?.max) || 0;
    // Неумирающий при умирании (core-12-m п.9): «тратит Очки Бесчестия на лечение,
    // игнорируя правило „лечение из отрицательных Ран поднимает их только до 0“» —
    // лечение идёт сперва в Отрицательные Раны, как у обычного лечения.
    const undyingDying = !!actor.getFlag?.("warhammer-dbc", "undyingDying");
    // Дар Покровителя — Раны касания Парии им не лечатся (аудит 20); снятие Отрицательных Ран — тоже лечение.
    const crit = Number(s.wounds?.critical) || 0;
    const cap = supernaturalHealAllowed(s, actor.getFlag?.("warhammer-dbc", PARIAH_SCAR_FLAG), healed + (clearNeg ? crit : 0));
    if (undyingDying || clearNeg) {
      const { computeWoundHealing } = await import("../sheets/tabs/wounds.mjs");
      Object.assign(upd, computeWoundHealing(s, cap.allowed));
      healed = Math.max(0, cap.allowed - (clearNeg ? crit : 0));
    } else {
      healed = Math.min(healed, cap.allowed);
      upd["system.wounds.value"] = Math.min(wmax, val + healed);
    }
    num = `+${healed}`;
    lines.push(`Исцеление: восстановлено <b>${healed}</b> Ран${clearNeg && cap.allowed >= crit ? ", сняты Отрицательные Раны" : ""}.`);
    if (cap.blocked > 0) lines.push(`${cap.blocked} Ран от касания Парии не лечатся сверхъестественным — только обычным лечением.`);
  } else if (key === "speed") {
    // Скорость (Cor 60+, стр. 438, core-10 п.4): кубик Инициативы = 10.
    const { applyInfamySpeed } = await import("../combat/infamy-speed-awaken.mjs");
    lines.push(await applyInfamySpeed(actor));
  } else if (key === "awaken") {
    // Пробуждение (Cor 60+): метка, снимает «без сознания» в начале следующего Хода.
    const { applyInfamyAwaken } = await import("../combat/infamy-speed-awaken.mjs");
    lines.push(await applyInfamyAwaken(actor));
  } else if (key === "recover") {
    for (const k of ["stunned", "dazed", "shocked"]) Object.assign(upd, conditionRemoveFields(k));
    lines.push("Приход в себя: снято Оглушение / Ступор / Шок.");
  } else if (key === "success" && patron.successBonusDice && cor >= (patron.successBonusDiceCor ?? Infinity)) {
    const r = await new Roll(patron.successBonusDice).evaluate(); rolls.push(r);
    num = `+${r.total}`;
    lines.push(`Вспышка Гения: +<b>${r.total}</b> Успехов к успешному тесту.`);
    if (out) out.successBonus = r.total;
  } else {
    lines.push(ability.desc);
    // Надбавки Черт к Усилению (Змеиный Язык: +1 Успех в социальных
    // взаимодействиях, rules/infamy-fail-success.mjs) — напоминанием в карточке.
    if (key === "boost") lines.push(...infamyBoostNotes(flag => hasRuleFlag(actor, flag)));
  }
  // Сфокусированный Гнев (Талант Берсерка, rules/focused-wrath.mjs): трата с полосы не привязана
  // к карточке атаки, поэтому усиление «Усиления»/«Переброса»/«Успеха» по Ненавистной цели — памятка
  // в карточке (цели — отмеченные на сцене). Сами +20 и Преимущество считает меню карточки атаки.
  const wrathNote = focusedWrathBarNote(actor, key,
    [...(game.user?.targets ?? [])].map(t => t.actor ?? t.document?.actor));
  if (wrathNote) lines.push(wrathNote);
  // Знания Веков (wdbc-1rno.23): «Усиление»/«Успех»/«Переброс» — кнопка
  // «бросить 1d10». Тест здесь неизвестен (трата с полосы, не с карточки
  // броска) — кнопка называет добытый Навык, решает игрок. Пусто для прочих
  // способностей и без мутации. Ветка «Вспышка Гения» выше — тоже «Успех».
  const koaBtn = knowledgeOfAgesButtonHtml(actor, { ability: key, spend });
  if (koaBtn) lines.push(koaBtn);

  await actor.update(upd);
  if (fatRes) await announceFatigueChange(actor, fatRes);
  const rollMode = game.settings.get("core", "rollMode");
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: ipCard(meta, `${ability.icon || "⚜"} ${ability.label} — ${esc(actor.name)}`,
      [...lines, free
        ? `<span style="font-size:0.82em;opacity:0.8;">Бесплатно (Ключевые Силы, раз в Раунд): Очко Бесчестия не потрачено. Осталось: <b>${ip}</b> / ${ipMax}.</span>`
        : spend.tempSpent
        ? `<span style="font-size:0.82em;opacity:0.8;">Из временного запаса: <b>${spend.tempSpent}</b>. Осталось Очков Бесчестия: <b>${spend.poolValue}</b> / ${ipMax}.</span>`
        : `<span style="font-size:0.82em;opacity:0.8;">Осталось Очков Бесчестия: <b>${spend.poolValue}</b> / ${ipMax}.</span>`], num),
    rolls, sound: rolls.length ? CONFIG.sounds.dice : undefined
  }, rollMode));
  return true;
}
