// module/apps/demon-summon.mjs
// ════════════════════════════════════════════════════════════════════════
//  Токен призванного демона на сцене — при успехе ритуала движкового типа
//  "summon" (module/apps/ritual-cast.mjs). Бестиарий (packs/bestiary) держит
//  ownership.PLAYER:"NONE" (стр. секретности статблоков, system.json) —
//  игрок НЕ может читать компендиум напрямую, поэтому в диалоге проведения
//  (module/sheets/ritual-cast-dialog.mjs) он вписывает имя демона и его Inf
//  ВРУЧНУЮ (ГМ называет их за столом), а поиск в Бестиарии по этому имени и
//  создание Актора/Токена делает активный ГМ — напрямую или сокет-релеем
//  (action:"summonDemon", тот же приём, что у itemUpdate в
//  module/socket-handlers.mjs).
//
//  Каждый вызов создаёт НОВУЮ копию Актора из Бестиария (не переиспользует
//  прежний): два одновременно призванных демона одного вида не должны шарить
//  Раны/состояния (тот же принцип, что у выдачи Миньона, apps/minion-creator.mjs).
// ════════════════════════════════════════════════════════════════════════

import { summonedCount } from "../rules/demonic-dominion.mjs";
import { currentScene } from "../constants/scene-nexus.mjs";
import { veilStepsFor } from "../rules/veil-steps.mjs";
import { destabilizeDurationSeconds } from "../rules/demon-destabilize.mjs";
import { DOMINION_IMMUNE_FLAG, dominionImmunity } from "../rules/hell-bottle.mjs";
import { startDestabilizeCountdown } from "../combat/demon-destabilize.mjs";
import { destabilizeFormSpec } from "../rules/demon-destabilize.mjs";
import { sendToGM } from "../helpers/gm-socket.mjs";

const BESTIARY_PACK = "warhammer-dbc.bestiary";
const TRAITS_PACK = "warhammer-dbc.traits";
// packs-src/traits/Thinner_Veil...json — не книжная Черта под своим
// названием, а реализация одной строки Дара «Инфернальный Оруженосец»
// (wdbc-1rno, шаг F): «...считает Завесу на Cor.b персонажа тоньше». Отдана
// демону автоматически при призыве, а не покупается — искать по точному id,
// не по имени (в отличие от Бестиария, здесь неоднозначности быть не должно).
const VEIL_THINNER_TRAIT_ID = "ArmigerVeilThin1";

/** Данные Черты «Тоньше Завесы» для вставки в data.items нового Актора. */
async function veilThinnerTraitData() {
  const pack = game.packs?.get(TRAITS_PACK);
  const doc = pack ? await pack.getDocument(VEIL_THINNER_TRAIT_ID).catch(() => null) : null;
  if (!doc) return null;
  const data = doc.toObject();
  delete data._id;
  return data;
}

/**
 * "English Name / Русское Имя" → русская часть, как в doombc-english-names-
 * project. Экспортирована — тем же сравнением по имени module/apps/
 * armiger-weapon.mjs находит СВОЕГО демона-Оруженосца (wdbc-1rno, шаг E).
 */
export function ruName(name) {
  const parts = String(name || "").split(" / ");
  return (parts.length > 1 ? parts.at(-1) : name).trim();
}

/**
 * Точное (без учёта регистра) совпадение по русской или полной подписи.
 * Экспортирована — тем же поиском пользуется module/apps/armiger-weapon.mjs
 * (демон-Оруженосец в оружие), не дублируя обход индекса Бестиария.
 */
export async function findBestiaryActor(name) {
  const pack = game.packs?.get(BESTIARY_PACK);
  if (!pack) return null;
  const index = await pack.getIndex();
  const needle = String(name || "").trim().toLowerCase();
  if (!needle) return null;
  const hit = index.find(e =>
    e.name.toLowerCase() === needle || ruName(e.name).toLowerCase() === needle);
  return hit ? pack.getDocument(hit._id) : null;
}

/**
 * Создать нового Актора-демона (копия из Бестиария) и токен на текущей
 * сцене — рядом с токеном ритуалиста, если он выбран на холсте, иначе в
 * центре сцены. Только ГМ: вызывающий код сам решает прямой вызов/релей
 * (см. defaultSpawnDemonFn ниже).
 *
 * `asMinion` (wdbc-1rno, Инфернальный Оруженосец/Рыцарь Бога — «контролировать
 * как Миньона без траты слотов Миньонов»): созданный демон сразу получает
 * system.masterUuid = ritualistUuid, попадая в панель МИНЬОНЫ вызывателя
 * (module/sheets/tabs/minions-panel.mjs) без единого купленного Таланта-слота,
 * и флаг armigerBound (module/rules/dominator.mjs::isOwnArmiger — автопобеда
 * во Владычестве против СВОЕГО демона, общий для обоих Даров). Без
 * ritualistUuid ставить некому — молча игнорируется, не бросает.
 *
 * `veilThinner` — ТОЛЬКО Инфернальный Оруженосец («считает Завесу на Cor.b
 * персонажа тоньше», wdbc-1rno шаг F): грант Черты «Тоньше Завесы», НЕ у
 * Рыцаря Бога — тот же asMinion, но книга не даёт ему этой строки, поэтому
 * это отдельный флаг, а не часть asMinion.
 *
 * `startDestabilize` — ТОЛЬКО Рыцарь Бога (не Оруженосец — тот бессрочный
 * слуга, книга о дестабилизации для него не пишет вовсе): призванный демон
 * в Истинной Форме нестабилен, книга даёт ему срок «1d10+2×W.b−Inf.b
 * (мин. 2) Раундов» до изгнания в Варп, растущий по ступеням истончения
 * Завесы (module/rules/demon-destabilize.mjs). W.b/Inf.b берутся с только
 * что созданного Актора демона (тех же полей, что читает module/apps/
 * armiger-weapon.mjs у demonInf), Завеса — с ТЕКУЩЕЙ сцены плюс аура Раны в
 * Реальности, накрывающая ритуалиста (module/rules/veil-steps.mjs — тот же
 * помощник, что у листа Демона-Принца).
 * @returns {Promise<{ok:boolean, reason?:string, actorName?:string, actorUuid?:string}>}
 */
export async function spawnDemonOnScene(name, ritualistUuid = "", { asMinion = false, veilThinner = false, startDestabilize = false,
  budget = "", successes = 1, demonUuid = "", hostile = false, immuneSuccesses = 0 } = {}) {
  // Ад в Бутылке: возвращается тот же демон (его лист остался в мире), а не новая копия.
  const kept = demonUuid ? await fromUuid(demonUuid).catch(() => null) : null;
  const keptDaemon = kept?.documentName === "Actor" && !kept.pack && (kept.type === "daemon" || kept.type === "demonPrince") ? kept : null;
  const src = keptDaemon ?? await findBestiaryActor(name);
  if (!src) return { ok: false, reason: `Демон «${name}» не найден в Бестиарии — разместите токен вручную.` };

  const scene = currentScene();
  if (!scene) return { ok: false, reason: "Нет активной сцены — токен демона не размещён." };

  // Бюджет Успехов считается по статблоку Бестиария ДО создания Актора: на
  // нехватку не остаётся осиротевшего демона с тикающим сроком.
  const count = budget ? summonedCount(budget, successes, src) : 1;
  if (count < 1) return { ok: false, reason: `Успехов не хватает ни на одного «${src.name}».` };

  const data = src.toObject();
  delete data._id;
  if (asMinion && ritualistUuid) {
    data.system = { ...(data.system ?? {}), masterUuid: ritualistUuid };
    // Тот же флаг, что у оружия из module/apps/armiger-weapon.mjs — «связан
    // ИМЕННО ритуалом без теста» (wdbc-1rno). module/rules/dominator.mjs
    // читает его для автопобеды во Владычестве против своего же Оруженосца
    // (шаг E) — не любой Миньон, а конкретно этот путь связывания.
    data.flags = { ...(data.flags ?? {}), "warhammer-dbc": { ...(data.flags?.["warhammer-dbc"] ?? {}), armigerBound: true } };
    // Шаг F (только Инфернальный Оруженосец): «считает Завесу на Cor.b
    // персонажа тоньше» — Черта, а не сразу готовый эффект, ровно так же,
    // как остальные выдачи Конструктора.
    if (veilThinner) {
      const traitData = await veilThinnerTraitData();
      if (traitData) data.items = [...(data.items ?? []), traitData];
    }
  }
  const actor = keptDaemon ?? await Actor.create(data);
  if (!actor) return { ok: false, reason: "Не удалось создать Актора демона." };

  // Призывающий нужен дважды: токен демона встаёт рядом с ним (ниже), а Завесу «здесь» тоже
  // меряют по нему — он стоит в ауре Раны в Реальности или нет.
  const ritualistActor = ritualistUuid ? await fromUuid(ritualistUuid).catch(() => null) : null;

  if (immuneSuccesses > 0) {
    await actor.setFlag("warhammer-dbc", DOMINION_IMMUNE_FLAG,
      dominionImmunity(immuneSuccesses, { now: game.time?.worldTime ?? 0, combat: game.combat ?? null }));
  }

  // wdbc-1rno, Рыцарь Бога: срок дестабилизации Истинной Формы — только
  // здесь, не у Оруженосца (см. докстринг выше). W.b/Inf.b — уже готовые
  // числа на только что созданном Акторе (бестиарные статблоки хранят
  // characteristics.*.bonus напрямую, не производным полем).
  if (startDestabilize) {
    // Вселение в труп (startDestabilize: "vessel") — 1d5 Дней, Истинная Форма — 1d10 Раундов (стр. 394).
    const form = destabilizeFormSpec(startDestabilize);
    const wb = Number(actor.system?.characteristics?.wp?.bonus) || 0;
    const infB = Number(actor.system?.characteristics?.inf?.bonus) || 0;
    const roll = await new Roll(form.die).evaluate();
    const rollTotal = roll.total + (form.fixed ? 0 : 2 * wb - infB);
    // Завеса сцены + аура Раны в Реальности, накрывающая призывающего (Sahara 3-28, пачка I4).
    const veil = form.veilFor(veilStepsFor(ritualistActor, { scene }).total);
    const duration = destabilizeDurationSeconds(rollTotal, veil, { minRoll: 2 });
    // combat/veilTotal — для второго, РАУНДНОГО срока: при Завесе ниже
    // единицы книга меряет дестабилизацию Раундами, а они worldTime не
    // двигают (см. startDestabilizeCountdown).
    await startDestabilizeCountdown(actor, game.time?.worldTime ?? 0, duration,
                                    { veilTotal: veil, combat: game.combat ?? null });
  }

  let x = scene.dimensions?.width ? scene.dimensions.width / 2 : 1000;
  let y = scene.dimensions?.height ? scene.dimensions.height / 2 : 1000;
  const ritualistToken = ritualistActor
    ? canvas?.tokens?.placeables?.find(t => t.actor?.uuid === ritualistActor.uuid) : null;
  if (ritualistToken) {
    const grid = scene.grid?.size || 100;
    x = ritualistToken.document.x + grid;
    y = ritualistToken.document.y + grid;
  }

  // Бюджет Успехов (core-8 п.1.6, rules/demonic-dominion.mjs::summonedCount):
  // Презреннейшие — до Успехи низших, Воинство — 1/2/5 Успехов за низшего/
  // высшего зверя/колесницу. Один Актор, токены несвязанные — у каждого свои Раны.
  const grid = scene.grid?.size || 100;
  const docs = [];
  for (let i = 0; i < count; i++) {
    const tokenDoc = await actor.getTokenDocument({ x: x + (i % 5) * grid, y: y + Math.floor(i / 5) * grid });
    const obj = tokenDoc.toObject();
    if (count > 1) obj.actorLink = false;
    if (hostile) obj.disposition = globalThis.CONST?.TOKEN_DISPOSITIONS?.HOSTILE ?? -1;
    docs.push(obj);
  }
  await scene.createEmbeddedDocuments("Token", docs);
  return { ok: true, actorName: actor.name, actorUuid: actor.uuid, count };
}

/**
 * ГМ — напрямую; иначе — сокет-релей (обработчик — module/socket-handlers.mjs,
 * action:"summonDemon"). Не бросает: результат уходит уведомлением ГМу
 * (нет активного ГМа — предупреждение игроку, без токена).
 */
export async function defaultSpawnDemonFn(name, ritualistUuid, { asMinion = false, veilThinner = false, startDestabilize = false,
  budget = "", successes = 1, demonUuid = "", hostile = false, immuneSuccesses = 0 } = {}) {
  if (!name) return { ok: false };
  if (game.user?.isGM) {
    const res = await spawnDemonOnScene(name, ritualistUuid, { asMinion, veilThinner, startDestabilize, budget, successes, demonUuid, hostile, immuneSuccesses });
    if (!res.ok) ui.notifications?.warn(res.reason);
    return res;
  }
  if (!game.users?.activeGM) {
    ui.notifications?.warn("Нет активного Мастера — токен демона не размещён, разместите вручную.");
    return { ok: false };
  }
  sendToGM("summonDemon", { name, ritualistUuid, asMinion, veilThinner, startDestabilize, budget, successes, demonUuid, hostile, immuneSuccesses });
  return { ok: true, relayed: true };
}
