// module/sheets/tabs/possession.mjs
//
// Вкладка «Одержимость» (DoomBC_Core 129-132): синергия хоста и вселённого
// низшего демона (Двойной Дух). Считает Симбиоз и его предел, бонусы хоста,
// профиль Проявления по Порче и каталог Даров с пометкой надетых.
//
// Функции принимают актора, а не лист. Расчёт вкладки берётся из actor.system и
// данных книги, поэтому проверяется без Foundry; Проявление, наоборот, бросает
// куб и пишет в чат — ему нужна заглушка (test/support/foundry-stub.mjs).

import { esc } from "../../helpers/utils.mjs";
import { TWIN_SPIRIT_DEMONS, twinSpiritMeta, manifestProfile,
         POSSESSION_GIFTS, POSSESSION_TALENTS } from "../../constants/possession.mjs";
import { giftNamesOf, ownedGiftNamesOf, giftNameOfItem, GIFT_OFF_FLAG, itemHasName } from "../../rules/predicates.mjs";
import { syncItemEffectsDisabledNow } from "../../apps/effects.mjs";
import { collectTestMods } from "../../rules/roll-mods.mjs";
import { twinDemonOf, twinDemonStats, controlTime, introspectionBonus, introspectionExtraGift } from "../../rules/twin-spirit.mjs";
import { requestTwinDemonSheet, openTwinDemonSheet, rollIntrospection, chooseMentor, castSharedSorcery, ascendTwinDemon } from "../../apps/twin-spirit.mjs";
import { hasActionEconomy, isEncounterActive, canSpendActionPoints, spendActionPoints } from "../../combat/action-economy.mjs";
import { testOutcome } from "../../rules/roll-outcome.mjs";
import { clawSideOf, CLAW_SIDE_FLAG } from "../../rules/possession-weapon-gifts.mjs";

/** Талант «Reality Ripple / Рябь Реальности» (корбук стр. 114). */
const hasRealityRipple = actor => [...(actor?.items ?? [])].some(i => i?.type === "talent" && itemHasName(i, "Reality Ripple"));

// Группировка каталога Даров Одержимого по группам (для вкладки «Одержимость»).
// activeSet — включённые Дары, ownedSet — все Дары на листе (кнопка вкл/выкл), limit — предел активных.
export function _groupGifts(activeSet = new Set(), ownedSet = activeSet, limit = Infinity, clawSide = "right") {
  const full = activeSet.size >= limit;
  const order = ["Защита","Движение","Трансформация","Оружие","Усилители","Стрельба","Единение"];
  const map = new Map(order.map(g => [g, []]));
  for (const g of POSSESSION_GIFTS) {
    (map.get(g.group) || map.set(g.group, []).get(g.group)).push({
      name: g.name, cost: g.cost ? `${g.cost} xp` : "Базовый", sym: g.sym, text: g.text,
      active: activeSet.has(g.name), owned: ownedSet.has(g.name),
      locked: ownedSet.has(g.name) && !activeSet.has(g.name) && full,
      // Клешня: на какой руке +4 брони (ответ Сергея 26.12, 11А; кнопка .poss-gift-side-btn).
      sideLabel: g.name === "Клешня" && ownedSet.has(g.name) ? (clawSide === "left" ? "левая рука" : "правая рука") : ""
    });
  }
  return order.map(g => ({ group: g, gifts: map.get(g) || [] }));
}

export function possessionContext(actor) {
  const system = actor.system;
  const p    = system.possession || {};
  const meta = twinSpiritMeta(p.demon || "katart");
  const cor  = system.corruption?.value ?? 0;
  const infB = system.characteristics?.inf?.bonus ?? 0;
  const corB = Math.floor(cor / 10);
  const prof = manifestProfile(cor);
  const sym  = Math.max(0, Math.min(5, Number(p.symbiosis) || 0));
  // Симбиоз ограничен min(Inf/15, Cor/15) окр.▼
  const symLimit = Math.max(0, Math.min(5, Math.floor(Math.min(cor, (system.characteristics?.inf?.total ?? 0)) / 15)));
  // Максимум времени контроля демона (книга, Twin Spirit): «10 − W.b ХОСТА
  // часов (минимум 1)». Симбиоз даёт хосту +5 к W за пункт именно «в расчёте
  // попыток демона перехватить контроль и макс. времени контроля». Раны демона
  // на срок не влияют. «Неограниченно, если W демона выше» — по листу демона
  // (rules/twin-spirit.mjs), пока листа нет — только часы.
  const hostW  = (system.characteristics?.wp?.total ?? 0) + sym * 5;
  const demon  = twinDemonStats(twinDemonOf(actor));
  const ctrl   = controlTime(hostW, demon?.wp ?? null);
  const hasTalent = n => [...(actor.items ?? [])].some(i => i?.type === "talent" && itemHasName(i, n));
  const mv = system.movement ?? {};
  // Активные Дары на акторе (предметы-таланты «… / Дар: X») и лимит по профилю.
  const activeGiftSet = giftNamesOf(actor);
  return {
    p, meta, cor, prof, sym, symLimit,
    demonOptions: TWIN_SPIRIT_DEMONS.map(d => ({ key: d.key, label: d.label, godLabel: (twinSpiritMeta(d.key).godLabel), selected: d.key === (p.demon || "katart") })),
    symOptions: [0,1,2,3,4,5].map(n => ({ n, selected: n === sym })),
    symPips: [1,2,3,4,5].map(n => ({ on: n <= sym, over: n > symLimit })),
    socialBonus: sym * 10,
    hostWBonus:  sym * 5,
    controlHours: ctrl.hours,
    controlUnlimited: ctrl.unlimited,
    // Лист демона Двойного Духа (apps/twin-spirit.mjs): числа и кнопки Талантов, которым он нужен.
    demon,
    introspection: hasTalent("Introspection") ? { bonus: introspectionBonus(actor) } : null,
    mentor: hasTalent("Mentor"),
    sharedSorcery: hasTalent("Shared Sorcery"),
    sharedSlaughter: hasTalent("Shared Slaughter"),
    risingTogether: hasTalent("Rising Together"),
    greaterTalent: hasTalent("Greater Possessed"),
    // Рябь Реальности: показать кнопку «⚡ Сменить Дары» (.poss-reality-ripple-btn, вёрстка — роль UI).
    realityRipple: hasRealityRipple(actor),
    spider: hasTalent("Дар: Паук")
      ? { half: Math.floor((Number(mv.halfMove) || 0) / 2), move: Math.floor((Number(mv.move) || 0) / 2),
          fullHalf: Number(mv.halfMove) || 0, fullMove: Number(mv.move) || 0 } : null,
    naturalArmour: corB,
    regen: Math.ceil(corB / 2),
    demonWShield: demon ? `1-${demon.wp}` : "",
    giftGroups: _groupGifts(activeGiftSet, ownedGiftNamesOf(actor), prof.gifts + introspectionExtraGift(actor), clawSideOf(actor)),
    // Таланты архетипа: только Неделимого + бога вселённого демона.
    talents: POSSESSION_TALENTS.filter(t => t.god === "Неделимый" || t.god === meta.godLabel),
    greaterPossessed: !!p.greaterPossessed,
    // Проявление: состояние и применённые авто-бонусы
    manifested: !!p.manifested,
    applied: (system.possessionActive?.applied) || [],
    activeGiftCount: activeGiftSet.size,
    giftLimit: prof.gifts + introspectionExtraGift(actor),
    giftsOver: activeGiftSet.size > prof.gifts + introspectionExtraGift(actor),
    // Руны True Tongue (генерируются в шаблоне; сюда — сид анимации по богу)
    runeSeed: (p.demon || "katart").length * 7 % 12
  };
}

/**
 * Проявление демона и обратное заключение (полудействие). Вход в Проявление —
 * тест Cor+20; при Провале Порча растёт на единицу, но форма всё равно
 * включается: демон уже наружу.
 *
 * Цена (Sahara 584-4d33): в бою и вход, и выход — полудействие (1 ОД); вне боя
 * экономики действий нет. Рябь Реальности даёт вход свободным действием за
 * 1 Порчу — игрок выбирает в окне («может»); выход Талант не удешевляет.
 */
export async function toggleManifest(actor) {
  const sys  = actor.system;
  const p    = sys.possession || {};
  const now  = !p.manifested;
  const meta = twinSpiritMeta(p.demon || "katart");
  const updates = { "system.possession.manifested": now };

  const inCombat = isEncounterActive() && hasActionEconomy(actor);
  let rippleCor = 0;
  if (inCombat) {
    const useRipple = now && hasRealityRipple(actor) && !!(await foundry.applications.api.DialogV2.confirm({
      window: { title: "Рябь Реальности" },
      content: "<p>Провести Проявление свободным действием, получив 1 Порчи?</p><p>«Нет» — обычное Проявление за полудействие.</p>",
      rejectClose: false
    }));
    if (useRipple) rippleCor = 1;
    else {
      const what = now ? "Проявление" : "Заключить демона";
      if (!canSpendActionPoints(actor, 1, { physical: false })) {
        ui.notifications?.warn(`⚠️ ${actor.name}: ${what} — нужно полудействие (1 ОД).`);
        return;
      }
      if (!await spendActionPoints(actor, 1, { physical: false })) return;
    }
  }

  if (now) {
    const cor    = sys.corruption?.value ?? 0;
    // Общий сбор модификаторов (wdbc-ct65.2): Порог теста Проявления считался
    // мимо реестра правил — ни Усталость, ни Черты в него не попадали.
    // Кламп «не выше 100» остаётся на самой Порче: он про её шкалу, а
    // модификаторы теста ложатся поверх, как у любого другого теста.
    const ruleMods = collectTestMods(actor, { kind: "skill", char: "cor" });
    const target = Math.min(100, cor + 20) + ruleMods.total;
    const roll   = await (new Roll("1d100")).evaluate();
    const success = testOutcome(roll.total, target).success;
    const corGain = (success ? 0 : 1) + rippleCor;
    if (corGain) updates["system.corruption.value"] = Math.min(100, cor + corGain);
    // Дар «Гигант»: «+10 к максимуму И ТЕКУЩЕМУ количеству Ран». Максимум
    // добавляет сам пересчёт листа (rules/character.mjs), текущие Раны — здесь,
    // один раз при входе в Проявление; при выходе их срезает ветка выхода ниже.
    if (giftNamesOf(actor).has("Гигант")) {
      const w = sys.wounds || {};
      const cap = (Number(w.effectiveMax ?? w.max) || 0) + 10;
      updates["system.wounds.value"] = Math.min(cap, (Number(w.value) || 0) + 10);
    }
    const body = `
      <div class="wh-poss-card" style="--gc:${meta.color}">
        <div class="wh-poss-card-h">⛧ ПРОЯВЛЕНИЕ — ${meta.label} (${meta.godLabel})</div>
        <div class="wh-poss-card-r">Тест Cor+20${ruleMods.parts.map(p => ` ${p}`).join("")}: <b>${roll.total}</b> против <b>${target}</b> —
          <span class="${success ? "ok" : "bad"}">${success ? "Успех" : "Провал: +1 Порчи"}</span></div>
        ${rippleCor ? `<div class="wh-poss-card-r">Рябь Реальности: Проявление свободным действием, +1 Порчи.</div>` : ""}
        <div class="wh-poss-card-n">Демон перестраивает тело в боевую форму. Броня/одежда сплавляются с формой.</div>
      </div>`;
    await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: body });
  } else {
    // Выход из Проявления: Дар «Гигант» отдаёт +10 к максимуму, а производный
    // кламп character.mjs работает только пока у максимума есть поправка — без
    // этого среза на листе оставалось бы «20 из 10» (Sahara 20-10). Срезаем
    // хранимое значение до максимума БЕЗ поправки Дара; Раны ниже него не
    // трогаем.
    const w = sys.wounds || {};
    const giant = (w.maxMods || [])
      .filter(m => /Гигант/.test(m?.label ?? ""))
      .reduce((sum, m) => sum + (Number(m.value) || 0), 0);
    if (giant) {
      const newMax = Math.max(0, (Number(w.effectiveMax ?? w.max) || 0) - giant);
      if ((Number(w.value) || 0) > newMax) updates["system.wounds.value"] = newMax;
    }
    ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-poss-card" style="--gc:${meta.color}"><div class="wh-poss-card-h">Демон заключён — смертная форма</div></div>`
    });
  }
  await actor.update(updates);
}

/**
 * Рябь Реальности (книга, стр. 114): «может … сменить любое количество Даров за
 * свободное действие, получив 1 Порчи». Сами Дары меняются перетаскиванием, как
 * всегда; кнопка платит цену и пишет карточку. ОД не тратятся (свободное).
 * @returns {Promise<boolean>} false — нет Таланта
 */
export async function realityRippleSwapGifts(actor) {
  if (!actor || !hasRealityRipple(actor)) return false;
  const cor = Number(actor.system?.corruption?.value) || 0;
  await actor.update({ "system.corruption.value": Math.min(100, cor + 1) });
  const meta = twinSpiritMeta(actor.system?.possession?.demon || "katart");
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-poss-card" style="--gc:${meta.color}">
      <div class="wh-poss-card-h">⚡ Рябь Реальности — ${esc(actor.name)}</div>
      <div class="wh-poss-card-r">Смена Даров свободным действием: +1 Порчи (${cor} → ${Math.min(100, cor + 1)}). Новые Дары перетащите на лист, старые снимите.</div>
    </div>`
  });
  return true;
}

/**
 * Включить/выключить Дар без удаления (макет одобрен Сергеем 25.12). Выключенный Дар
 * остаётся на листе, бонусов не даёт и в предел активных не входит. В Проявлении —
 * полудействие в бою и карточка в чат; вне Проявления — бесплатно.
 * @returns {Promise<boolean>} true — переключено
 */
export async function toggleGift(actor, giftName) {
  const item = [...(actor?.items ?? [])].find(i => giftNameOfItem(i) === giftName);
  if (!item) return false;
  const turnOn = !!item.flags?.["warhammer-dbc"]?.[GIFT_OFF_FLAG];
  const p = actor.system?.possession ?? {};
  const limit = manifestProfile(actor.system?.corruption?.value ?? 0).gifts + introspectionExtraGift(actor);
  if (turnOn && giftNamesOf(actor).size >= limit) {
    ui.notifications?.warn(`⚠️ ${actor.name}: активных Даров уже ${limit} — сначала выключите другой.`);
    return false;
  }
  const manifested = !!p.manifested;
  if (manifested && isEncounterActive() && hasActionEconomy(actor)) {
    if (!canSpendActionPoints(actor, 1, { physical: false })) {
      ui.notifications?.warn(`⚠️ ${actor.name}: сменить Дар в Проявлении — нужно полудействие (1 ОД).`);
      return false;
    }
    if (!await spendActionPoints(actor, 1, { physical: false })) return false;
  }
  // «Гигант» в Проявлении: ±10 к текущим Ранам вместе с максимумом — как при входе и выходе (toggleManifest).
  const w = actor.system?.wounds ?? {}, cur = Number(w.value) || 0, max = Number(w.effectiveMax ?? w.max) || 0;
  const giant = manifested && giftName === "Гигант"
    ? { "system.wounds.value": turnOn ? Math.min(max + 10, cur + 10) : Math.min(cur, Math.max(0, max - 10)) } : null;
  await item.update({ [`flags.warhammer-dbc.${turnOn ? "-=" : ""}${GIFT_OFF_FLAG}`]: turnOn ? null : true });
  await syncItemEffectsDisabledNow(item);
  if (giant) await actor.update(giant);
  // Выданное Даром (Когти, Рога, Черты) приходит и уходит вместе с ним: хук updateItem смену флага не видит.
  const { syncGrantedAbilities, syncGrantedEquipment } = await import("../../apps/mechanics.mjs");
  await syncGrantedAbilities(item);
  await syncGrantedEquipment(item);
  if (manifested) {
    const meta = twinSpiritMeta(p.demon || "katart");
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-poss-card" style="--gc:${meta.color}"><div class="wh-poss-card-h">⛧ ${turnOn ? "Дар пробуждён" : "Дар погашен"}: ${esc(giftName)}</div>`
        + `<div class="wh-poss-card-r">${esc(actor.name)} в Проявлении — полудействие.</div></div>`
    });
  }
  return true;
}

export function activatePossessionListeners(html, actor) {
  html.find(".poss-gift-toggle").on("click", async ev => {
    ev.preventDefault();
    await toggleGift(actor, ev.currentTarget.dataset.gift);
  });
  html.find(".poss-manifest-btn").on("click", async ev => {
    ev.preventDefault();
    await toggleManifest(actor);
  });
  const on = (sel, fn) => html.find(sel).on("click", async ev => { ev.preventDefault(); await fn(); });
  on(".poss-demon-create", () => requestTwinDemonSheet(actor));
  on(".poss-demon-open", () => openTwinDemonSheet(actor));
  on(".poss-introspection", () => rollIntrospection(actor));
  on(".poss-mentor", () => chooseMentor(actor));
  on(".poss-shared-sorcery", () => castSharedSorcery(actor));
  on(".poss-rising", () => ascendTwinDemon(actor, "rising"));
  on(".poss-greater", () => ascendTwinDemon(actor, "greater"));
  on(".poss-reality-ripple-btn", () => realityRippleSwapGifts(actor));
  on(".poss-gift-side-btn", () => chooseClawSide(actor));
}

/** Окно «Какая рука — Клешня» (шаблон UI claw-hand.hbs); пишет флаг на предмет-Дар. Закрыли — без изменений. */
export async function chooseClawSide(actor) {
  const gift = [...(actor?.items ?? [])].find(i => i?.type === "talent" && itemHasName(i, "Pincer"));
  if (!gift) return null;
  const content = await foundry.applications.handlebars.renderTemplate("systems/warhammer-dbc/templates/apps/claw-hand.hbs", { side: clawSideOf(actor) });
  const side = await foundry.applications.api.DialogV2.wait({
    window: { title: `Клешня — ${actor.name}` }, classes: ["warhammer-dbc", "wh-holo"], content, rejectClose: false,
    buttons: [{ action: "ok", label: "Принять", default: true, callback: (_e, btn) => btn.form.elements.side.value }]
  }).catch(() => null);
  if (side !== "left" && side !== "right") return null;
  await gift.setFlag("warhammer-dbc", CLAW_SIDE_FLAG, side);
  return side;
}
