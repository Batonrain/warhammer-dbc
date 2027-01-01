// module/sheets/ritual-cast-dialog.mjs
// ════════════════════════════════════════════════════════════════════════
//  Диалог «Провести ритуал» — кнопка на строке ритуала листа персонажа
//  (module/sheets/tabs/rituals.mjs, templates/actor/parts/tab-psy.hbs).
//
//  Разметка/стили — перенесены из бывшей вкладки «Ритуалы» окна «Завеса и
//  Мистика» (.wv-block/.wv-rit-*, styles/ui/veil.css) почти без изменений:
//  тот же грид, те же пилюли-модификаторы с цветом pos/neg, та же сводка
//  порога. Обёрнуто в .wh-veil-app — оттуда CSS-переменные темы (--wv-*).
//  Отличие от прежней консоли — книжные числа предмета (путь теста,
//  Сложность/testMod, Отвращение/Провал) READ-ONLY, полей выбора
//  Ритуалиста/пресета/предмета нет (актор и предмет уже даны кнопкой):
//  редактируются только ситуативные модификаторы конкретного проведения.
//  Решение пользователя 29.08.2026 (план — в личных заметках автора правки,
//  вне репозитория).
//
//  Сама математика/бросок — module/apps/ritual-cast.mjs (ritualThreshold/
//  castRitual), тот же приём диалога с живым порогом, что и у Навыка/Атаки:
//  один readRitualForm(form), живой пересчёт на любой change/input.
// ════════════════════════════════════════════════════════════════════════

import { newRitualState, ritualThreshold, castRitual } from "../apps/ritual-cast.mjs";
import { RITUAL_TYPES_MAP, RITUAL_SUMMON_MODS, CURSE_FAMILIARITY, CURSE_SYMPATHY, SUMMON_FORMS,
         ritualPathOptions, buildRitualSkills } from "../constants/rituals.mjs";
import { WARP_GODS } from "../constants/veil.mjs";
import { isHerdSpiritsRitual } from "../apps/herd-spirits-summon.mjs";
import { esc } from "../helpers/utils.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { ritualVeilGate, ritualVeilMessage } from "../rules/veil-steps.mjs";
import { DARK_SEER_FLAG, darkSeerPaths } from "../rules/dark-seer.mjs";
import {
  ROLE_PRIMARY, ROLE_RESERVE, INSTRUCTOR_PREP_HOURS, ritualAssistantRejection, addAssistant,
  removeAssistant, setAssistantRole, setAssistantSacrificed
} from "../rules/ritual-assistants.mjs";

const sgn = n => (n >= 0 ? "+" : "") + n;

/**
 * Строки списка ассистентов (rows — d.assistantRows из ritualThreshold:
 * оценённые, с ok/failed). Негодному жертва не предлагается и причина написана
 * прямо в строке — он исключён из броска. «Запасным» — только при Запасных
 * Планах; «в основные» у негодного запасного заблокирована.
 */
export function assistantRowsHtml(rows, { fallbacks = false } = {}) {
  return (rows || []).map(r => {
    const u = esc(r.uuid);
    const reserve = r.role === ROLE_RESERVE;
    const badge = r.ok
      ? `<span class="wv-rit-abadge ok">годен</span>`
      : `<span class="wv-rit-abadge bad" title="Исключён из броска">не годен</span>`;
    const why = r.ok ? "" : `<div class="wv-rit-awhy">${(r.failed || []).map(esc).join("; ")}</div>`;
    const sac = (!reserve && r.ok)
      ? `<label class="wv-rit-cb" title="Принесён в жертву в конце ритуала: +10 к Порогу (стр. 393-425)">
           <input type="checkbox" data-sac="${u}" ${r.sacrificed ? "checked" : ""}/> в жертву</label>` : "";
    const toReserve = (!reserve && fallbacks)
      ? `<button type="button" data-act="reserve" data-uuid="${u}" title="Запасной ассистент (Запасные Планы): бонуса не даёт">→ запасной</button>` : "";
    const toPrimary = reserve
      ? `<button type="button" data-act="primary" data-uuid="${u}" ${r.ok ? "" : "disabled"} title="Запасной заменяет выбывшего основного">→ основной</button>` : "";
    return `<div class="wv-rit-arow ${r.ok ? "" : "blocked"}">
      <span class="wv-rit-aname">${esc(r.name)}</span>
      <span class="wv-rit-arole">${reserve ? "запасной" : "основной"}</span>
      ${badge}${sac}${toReserve}${toPrimary}
      <button type="button" data-act="remove" data-uuid="${u}" title="Убрать (выбыл)">✕</button>
      ${why}
    </div>`;
  }).join("");
}

/** Ситуативные модификаторы, вписанные игроком в форму. `paths` — из ritualPathOptions. */
function readRitualForm(form, paths) {
  const el = sel => form.querySelector(sel);
  const all = sel => [...form.querySelectorAll(sel)];
  const summon = {};
  all("[data-summon]").forEach(cb => { summon[cb.dataset.summon] = cb.checked; });
  const curseSymp = {};
  all("[data-symp]").forEach(cb => { curseSymp[cb.dataset.symp] = cb.checked; });
  const extraSel = {};
  all("[data-extra]").forEach(cb => { extraSel[cb.dataset.extra] = cb.checked; });

  const pathKey = el("#rit-path")?.value || "default";
  const path = paths.find(p => p.key === pathKey) || paths[0];

  const assistants = Math.max(0, parseInt(el("#rit-assistants")?.value) || 0);
  const assistSacrificed = Math.min(assistants, Math.max(0, parseInt(el("#rit-assist-sac")?.value) || 0));

  return {
    skillValue: path.skillValue, testChar: path.testChar, gmMod: path.gmMod,
    // Ведун Тьмы (rules/dark-seer.mjs): путь-двойник на I↔W — без Преимущества.
    darkSeerSwap: !!path.darkSeerSwap,
    // Безымянные ассистенты числом (толпа без листов); именованные — список
    // assistantList из замыкания диалога, добавляется вызывающим.
    assistants, assistSacrificed,
    // «8 часов подготовки» Таланта Инструктор — каждый раз заново (книга).
    instructorPrepared: !!el("#rit-instructor")?.checked,
    // Богохульная Инкантация: время ритуала вдвое — Преимущество (591-r5).
    blasphemousDouble: !!el("#rit-blasphemous")?.checked,
    curseFam: el("#rit-curse-fam")?.value || "close",
    psyker: !!el("#rit-psyker")?.checked,
    psykerBonus: Math.max(0, parseInt(el("#rit-psyker-bonus")?.value) || 0),
    numMod: parseInt(el("#rit-num-mod")?.value) || 0,
    demonName: (el("#rit-demon-name")?.value || "").trim(),
    demonInf: Math.max(0, parseInt(el("#rit-demon-inf")?.value) || 0),
    // Бог демона нужен не для поиска в Бестиарии, а для двух строк
    // Модификаторов Призыва, которые считаются по листу ритуалиста (или,
    // у фиксированного демона — asWeapon, тот же скрытый инпут, что и у
    // demonName/demonInf выше).
    demonGod: el("#rit-demon-god")?.value || "",
    // wdbc-1rno, шаг D: оружие-сосуд для вселения (item.system.asWeapon) —
    // id предмета на самом Ритуалисте, выбранного в диалоге.
    weaponId: el("#rit-target-weapon")?.value || "",
    // wdbc-1rno, «Рыцарь Бога»: скакун/техника-сосуд для вселения
    // (item.system.asMount) — UUID Актора, не предмет (module/apps/demon-mount.mjs).
    mountUuid: el("#rit-target-mount")?.value || "",
    summon, curseSymp, extraSel
  };
}

/** Пилюля-модификатор — та же разметка/классы, что были в консоли Завесы. */
function modPill(key, label, value, attr, checked = false) {
  const pos = value >= 0;
  return `<label class="wv-rit-mod ${checked ? "on" : ""} ${pos ? "pos" : "neg"}">
    <input type="checkbox" ${attr}="${key}" ${checked ? "checked" : ""}/>
    <span class="wv-rit-modv">${sgn(value)}</span><span>${esc(label)}</span>
  </label>`;
}

function breakdownRows(rows) {
  return rows.map(r => `<div class="wv-rit-brow ${r.primary ? "primary" : ""}">
    <span>${esc(r.label)}</span><b>${r.signed}</b></div>`).join("");
}

export async function showRitualCastDialog(actor, item) {
  if (!actor || !item) return;
  const base = newRitualState(actor, item);
  const d0 = ritualThreshold(base, actor, item);
  const s = item.system || {};
  // Ведун Тьмы (Демонолог): к каждому пути на I/W — двойник на другой
  // Характеристике (rules/dark-seer.mjs); без Черты список прежний.
  const paths = darkSeerPaths(ritualPathOptions(actor, item, buildRitualSkills),
    hasRuleFlag(actor, DARK_SEER_FLAG));

  const assistMin = Number(s.assistMin) || 0;
  const assistMax = Number(s.assistMax) || 0;
  const hasAssists = !!(assistMin || assistMax);
  const typeLabel = RITUAL_TYPES_MAP[base.type]?.label || base.type;

  // Несколько равноценных путей теста (стр. 393-425: «...или Y, или Z...») —
  // дропдаун; один путь — как раньше, просто подпись без выбора.
  const pathBlock = paths.length > 1
    ? `<select id="rit-path" class="wv-rit-wide">${paths.map(p =>
        `<option value="${p.key}">${esc(p.label)}</option>`).join("")}</select>`
    : `<span class="wv-rit-wide">${d0.rows[0]?.label ? esc(d0.rows[0].label) : "— навык не задан —"}</span>`;

  const extraBlock = (s.extraMods || []).length ? `
    <div class="wv-block">
      <div class="wv-block-title">Модификаторы ритуала</div>
      <div class="wv-rit-mods">
        ${s.extraMods.map((m, i) => modPill(String(i), m.label, Number(m.value) || 0, "data-extra")).join("")}
      </div>
    </div>` : "";

  const summonBlock = d0.isSummonLike ? `
    <div class="wv-block">
      <div class="wv-block-title">Модификаторы призыва</div>
      ${d0.eruditeInfernal ? `<div class="wv-hint">Эрудит-Инфернал: штрафы за незнание демона (−10, −30, −40) не действуют — галочки на них Порог не меняют.</div>` : ""}
      <div class="wv-rit-mods">
        ${RITUAL_SUMMON_MODS.map(m => modPill(m.key, m.label, m.value, "data-summon")).join("")}
      </div>
    </div>` : "";

  // Бестиарий игроку не виден (ownership.PLAYER:"NONE") — демона и его Inf
  // называет ГМ за столом, поиск/токен на успехе делает он же
  // (module/apps/demon-summon.mjs). Только для type:"summon" (см. заголовок
  // castRitual) появляется токен — у Владычества/Связывания/Врат демон
  // просто уходит в −Inf модификатор и подпись карточки.
  // Призыв Духов Стада (wdbc-xxb7) — не именованный демон с Inf-модификатором,
  // а бюджет успехов на Минотавров/Троллей/Великанов; поле «Демон» тут не
  // подходит вовсе (module/apps/herd-spirits-summon.mjs, кнопка в карточке
  // после броска — распределение известно только по итогу успехов).
  const isHerdSpirits = isHerdSpiritsRitual(item);
  // Инфернальный Оруженосец и т.п. (wdbc-1rno) называют демона не ГМ за
  // столом, а сам предмет (item.system.demonName, книжное имя фиксировано
  // Даром) — поле остаётся скрытым инпутом с готовым значением, а не пустым
  // текстовым полем: иначе readRitualForm при отправке формы стирает
  // R.demonName пустой строкой, и авто-призыв (castNoTestRitual) решает, что
  // демона называть некому.
  const demonFixed = !!(item?.system?.demonName);
  const demonBlock = (d0.isSummonLike && !isHerdSpirits) ? (demonFixed ? `
    <div class="wv-block">
      <div class="wv-block-title">Демон</div>
      <div class="wv-rit-row">
        <label class="wv-rit-lbl">Демон</label>
        <span class="wv-rit-wide"><b>${esc(base.demonName)}</b>${base.demonInf ? ` (Inf ${base.demonInf})` : ""} — назван Даром, не редактируется.</span>
      </div>
      <input type="hidden" id="rit-demon-name" value="${esc(base.demonName)}"/>
      <input type="hidden" id="rit-demon-inf" value="${Number(base.demonInf) || 0}"/>
      <input type="hidden" id="rit-demon-god" value="${esc(base.demonGod || "")}"/>
    </div>` : `
    <div class="wv-block">
      <div class="wv-block-title">Демон</div>
      <div class="wv-rit-row">
        <label class="wv-rit-lbl" title="МИ называет демона за столом — Бестиарий игроку не виден">Имя</label>
        <input type="text" id="rit-demon-name" class="wv-rit-wide" placeholder="напр. Кровожад"/>
      </div>
      <div class="wv-rit-row">
        <label class="wv-rit-lbl" title="−Inf демона идёт штрафом на тест (напр. Призыв Демонического Владыки)">Inf</label>
        <input type="number" id="rit-demon-inf" class="wv-rit-xs" value="0" min="0"/>
        ${base.type === "summon" ? `<span class="wv-hint">При успехе МИ разместит токен на сцене.</span>` : ""}
      </div>
      <div class="wv-rit-row">
        <label class="wv-rit-lbl" title="Назовите Бога демона — Метку и Покровительство система посчитает по листу сама (+30 / +20)">Бог</label>
        <select id="rit-demon-god" class="wv-rit-wide">
          <option value="">— не назван —</option>
          ${WARP_GODS.map(g => `<option value="${g.key}">${esc(g.label)}</option>`).join("")}
        </select>
      </div>
    </div>`) : (isHerdSpirits ? `
    <div class="wv-block">
      <div class="wv-block-title">Духи Стада</div>
      <span class="wv-hint">При успехе число духов определят успехи броска — распределение (Минотавр/Тролль/Великан) МИ проведёт отдельным диалогом из карточки в чате.</span>
    </div>` : "");

  // wdbc-1rno, шаг D: «...может тем же ритуалом призвать его в своё оружие»
  // (Инфернальный Оруженосец) — item.system.asWeapon помечает второй Ритуал-
  // предмет мутации (не выбор внутри одного). Оружие своё, значит и список
  // берётся с самого Ритуалиста — Бестиарий тут ни при чём.
  const weapons = (actor.items ?? []).filter(i => i.type === "weapon");
  const weaponBlock = s.asWeapon ? `
    <div class="wv-block">
      <div class="wv-block-title">Оружие-сосуд</div>
      ${weapons.length ? `
      <div class="wv-rit-row">
        <label class="wv-rit-lbl">Оружие</label>
        <select id="rit-target-weapon" class="wv-rit-wide">
          ${weapons.map(w => `<option value="${w.id}">${esc(w.name)}</option>`).join("")}
        </select>
      </div>` : `<span class="wv-hint">На листе нет оружия — Оруженосец останется в Истинной Форме.</span>`}
    </div>` : "";

  // wdbc-1rno, «Рыцарь Бога»: «...может тем же ритуалом вселить [демона] в
  // ездовое животное или персональный транспорт» — item.system.asMount.
  // Сосуд — не предмет на Ритуалисте (как оружие выше), а отдельный Актор:
  // берём текущего скакуна с панели «ВЕРХОМ» (actor.system.mount.uuid), тот
  // же, что читает module/rules/mount.mjs::mountOf. Выбора из списка нет:
  // книга говорит про «личный транспорт, который он пилотирует единолично» —
  // это и есть уже назначенный скакун/техника, второго источника в системе нет.
  const currentMount = s.asMount && actor.system?.mount?.uuid
    ? await fromUuid(actor.system.mount.uuid).catch(() => null) : null;
  const mountBlock = s.asMount ? `
    <div class="wv-block">
      <div class="wv-block-title">Скакун/техника-сосуд</div>
      ${currentMount ? `
      <div class="wv-rit-row">
        <label class="wv-rit-lbl">Сейчас верхом на</label>
        <span class="wv-rit-wide"><b>${esc(currentMount.name)}</b></span>
      </div>
      <input type="hidden" id="rit-target-mount" value="${esc(currentMount.uuid)}"/>` : `<span class="wv-hint">На панели «ВЕРХОМ» не назначен скакун/техника — демон останется в Истинной Форме.</span>`}
    </div>` : "";

  const curseBlock = d0.isCurse ? `
    <div class="wv-block">
      <div class="wv-block-title">Проклятье — знакомство и симпатия</div>
      <div class="wv-rit-row">
        <label class="wv-rit-lbl">Знакомство</label>
        <select id="rit-curse-fam" class="wv-rit-wide">${CURSE_FAMILIARITY.map(f =>
          `<option value="${f.key}" ${f.key === "close" ? "selected" : ""}>${sgn(f.value)} · ${esc(f.label)}</option>`).join("")}</select>
      </div>
      <div class="wv-rit-mods">
        ${CURSE_SYMPATHY.map(m => modPill(m.key, m.label, m.value, "data-symp")).join("")}
      </div>
    </div>` : "";

  const formsBlock = d0.isSummonLike ? `
    <div class="wv-block wv-lore">
      <div class="wv-block-title">Формы призыва</div>
      ${SUMMON_FORMS.map(f => `<div class="wv-form"><b>${esc(f.label)}</b> — ${esc(f.dur)}
        <div class="wv-form-note">${esc(f.note)}</div></div>`).join("")}
    </div>` : "";

  // Ассистенты — список акторов с ролями (rules/ritual-assistants.mjs). Список
  // живёт в замыкании диалога: это выбор на ОДИН бросок, не состояние листа.
  // Требования к ним (assistReq) проверяются по каждому: негодный исключён из
  // броска. Числовые поля ниже — безымянные ассистенты без листа (толпа рабов),
  // они ничем не проверяются и работают как раньше.
  let assistantList = [];
  let lastD = d0;
  const assistBlock = hasAssists ? `
    <div class="wv-block">
      <div class="wv-block-title">Ассистенты (${assistMin}–${assistMax})</div>
      <div id="rit-assist-drop" class="wv-rit-assist-drop">Перетащите сюда актора-ассистента</div>
      <div id="rit-assist-list" class="wv-rit-assist-list"></div>
      <div class="wv-hint" id="rit-assist-count"></div>
      ${d0.instructor ? `<label class="wv-rit-cb wv-rit-instr" title="Талант «Инструктор»: ${INSTRUCTOR_PREP_HOURS} часов подготовки снижают требования к ассистентам на 1 ранг нужных Навыков (убирая требование на +0). Нужна каждый раз.">
        <input type="checkbox" id="rit-instructor"/> Инструктор: ${INSTRUCTOR_PREP_HOURS} ч подготовки (требования на ранг ниже)</label>` : ""}
      <div class="wv-rit-row">
        <label class="wv-rit-lbl" title="Ассистенты без листа персонажа: требования к ним не проверяются">Безымянных</label>
        <input type="number" id="rit-assistants" class="wv-rit-xs" value="0" min="0"/>
        <label class="wv-rit-lbl" title="Сколько безымянных принесены в жертву в конце ритуала (стр. 393-425: +10 за каждого) — не больше их числа">Жертва</label>
        <input type="number" id="rit-assist-sac" class="wv-rit-xs" value="0" min="0" max="0"/>
      </div>
    </div>` : "";

  const reqWarnHtml = d0.reqOk ? "" : `<div class="wv-rit-unmet">
    <b>Требования не выполнены:</b>${d0.reqFailed.map(f => `<div>${esc(f)}</div>`).join("")}</div>`;

  // Книжное «только при Истончении Завесы +N» (Sahara task-df48): Завеса там, где стоит ритуалист —
  // сцена плюс аура Раны в Реальности. Проведение проверит то же самое (castRitual): ГМ спросят,
  // игроку откажут, — поэтому предупреждаем заранее, до нажатия «Провести».
  const veilGate = ritualVeilGate(item, actor);
  const veilWarnHtml = veilGate.ok ? "" : `<div class="wv-rit-unmet">
    <b>${esc(ritualVeilMessage(veilGate))}</b>
    <div>${game.user?.isGM ? "МИ может продолжить вопреки." : "Пока Завеса не истончится, провести ритуал может только МИ."}</div></div>`;

  const content = `
    <div class="wh-veil-app wv-ritual-tab">
      <div class="wv-rit-grid">
        <div class="wv-rit-form">
          <div class="wv-block">
            <div class="wv-block-title">${esc(item.name)}</div>
            <div class="wv-rit-row">
              <label class="wv-rit-lbl">Путь</label>
              ${pathBlock}
            </div>
            <div class="wv-rit-row">
              <label class="wv-rit-lbl">Тип</label><span>${esc(typeLabel)}</span>
              <label class="wv-rit-lbl">Сложность</label><span id="rit-gmmod-display">${sgn(base.gmMod)}</span>
              <label class="wv-rit-lbl">Отвращение/Провал</label><span>+${base.aversionPerFail}</span>
            </div>
            ${reqWarnHtml}
            ${veilWarnHtml}
            <div class="wv-rit-row">
              <label class="wv-rit-cb" title="Псайкер-Ритуалист: +2×PR к тесту, но такой же бонус к броскам провала.">
                <input type="checkbox" id="rit-psyker"/> Псайкер
              </label>
              <input type="number" id="rit-psyker-bonus" class="wv-rit-xs" value="0" min="0" max="${d0.prMax}" title="До +2×PR = +${d0.prMax}"/>
            </div>
            ${d0.blasphemous ? `<label class="wv-rit-cb" title="Талант «Богохульная Инкантация»: ритуал идёт вдвое дольше — Преимущество на его тесты.">
              <input type="checkbox" id="rit-blasphemous"/> Богохульная Инкантация: время ×2 (Преимущество)</label>` : ""}
          </div>
          ${assistBlock}
          ${extraBlock}
          ${summonBlock}
          ${demonBlock}
          ${weaponBlock}
          ${mountBlock}
          ${curseBlock}
        </div>

        <div class="wv-rit-side">
          <div class="wv-block wv-rit-summary">
            <div class="wv-block-title">Тест ритуала</div>
            <div class="wv-rit-break" id="rit-rows">${breakdownRows(d0.rows)}</div>
            <div class="wv-rit-threshold">Порог: <b id="rit-total-display">${d0.threshold}</b></div>
          </div>
          <div class="wv-block">
            <div class="wv-block-title">Нумерология</div>
            <div class="wv-rit-row">
              <label class="wv-rit-lbl" title="Суммарный ручной бонус Темпоральной/Геомантической синергии (дата/место)">Бонус дат/мест</label>
              <input type="number" id="rit-num-mod" class="wv-rit-xs" value="0"/>
            </div>
          </div>
          ${formsBlock}
        </div>
      </div>
    </div>`;

  return foundry.applications.api.DialogV2.wait({
    window: { title: `Ритуал: ${item.name}` },
    classes: ["warhammer-dbc", "wh-holo", "wh-ritual-cast-dialog"],
    position: { width: 580 },
    content,
    rejectClose: false,
    buttons: [
      {
        action: "cast", icon: "fas fa-hand-sparkles", label: "Провести", default: true,
        callback: async (event, button) => {
          const R = { ...base, ...readRitualForm(button.form, paths), assistantList };
          await castRitual(R, actor, { item });
          return true;
        }
      },
      { action: "cancel", label: "Отмена", callback: () => false }
    ],
    render: (event, dialog) => {
      const form = dialog.element.querySelector("form") || dialog.element;
      const display = form.querySelector("#rit-total-display");
      const rowsEl = form.querySelector("#rit-rows");
      const gmModEl = form.querySelector("#rit-gmmod-display");
      // Псайкер-Ритуалист (стр. 393): «может выбрать получить бонус ДО +2×PR» —
      // галочка сама подставляет максимум, а не заставляет искать/множить PR
      // вручную; поле бонуса остаётся редактируемым, если психик хочет взять
      // меньше (тот же бонус летит и в бросок провала — риск, а не чистый плюс).
      form.querySelector("#rit-psyker")?.addEventListener("change", ev => {
        const bonusEl = form.querySelector("#rit-psyker-bonus");
        if (bonusEl) bonusEl.value = ev.currentTarget.checked ? d0.prMax : 0;
      });
      // «Жертва» не может быть больше числа присутствующих ассистентов —
      // потолок и текущее значение поля следуют за ним живьём.
      form.querySelector("#rit-assistants")?.addEventListener("input", ev => {
        const sacEl = form.querySelector("#rit-assist-sac");
        if (!sacEl) return;
        const max = Math.max(0, parseInt(ev.currentTarget.value) || 0);
        sacEl.max = String(max);
        if ((parseInt(sacEl.value) || 0) > max) sacEl.value = String(max);
      });
      const dropEl = form.querySelector("#rit-assist-drop");
      const listEl = form.querySelector("#rit-assist-list");
      const countEl = form.querySelector("#rit-assist-count");
      const update = () => {
        const R = { ...base, ...readRitualForm(form, paths), assistantList };
        const d = ritualThreshold(R, actor, item);
        lastD = d;
        if (listEl) listEl.innerHTML = assistantRowsHtml(d.assistantRows, { fallbacks: d.fallbacks });
        if (countEl) {
          const t = d.assistantTally;
          const anon = Math.max(0, R.assistants || 0);
          countEl.textContent = `Участвуют: ${t.primary + anon} (нужно ${assistMin}–${assistMax})`
            + (d.fallbacks ? ` · запасных: ${t.reserve}/${d.reserveMax}` : "")
            + (t.blocked ? ` · не годны (исключены): ${t.blocked}` : "");
        }
        display.textContent = d.threshold;
        rowsEl.innerHTML = breakdownRows(d.rows);
        if (gmModEl) gmModEl.textContent = sgn(R.gmMod || 0);
        form.querySelectorAll("[data-symp], [data-extra]").forEach(cb => {
          cb.closest(".wv-rit-mod")?.classList.toggle("on", cb.checked);
        });
        // Метка/Покровительство бога демона могут гореть без галочки — их
        // ставит система по листу; и они взаимоисключающие. Правило живёт в
        // ritualThreshold, сюда приходит уже готовый ответ (d.summonOn/
        // d.summonAuto), чтобы не завести второй его экземпляр в разметке.
        form.querySelectorAll("[data-summon]").forEach(cb => {
          const pill = cb.closest(".wv-rit-mod");
          if (!pill) return;
          pill.classList.toggle("on", d.summonOn.includes(cb.dataset.summon));
          pill.classList.toggle("auto", d.summonAuto.includes(cb.dataset.summon));
        });
      };
      // Ассистенты-акторы: дроп, смена роли, жертва, выбытие. Правила — в
      // rules/ritual-assistants.mjs; здесь только перевод событий в вызовы и
      // показ причины отказа. Состояние меняется ДО update(), и update зовётся
      // явно: событие change от чекбокса всплывёт к форме позже и лишь повторит расчёт.
      const rowOf = uuid => lastD.assistantRows.find(r => r.uuid === uuid);
      if (dropEl) {
        dropEl.addEventListener("dragover", ev => { ev.preventDefault(); dropEl.classList.add("over"); });
        dropEl.addEventListener("dragleave", () => dropEl.classList.remove("over"));
        dropEl.addEventListener("drop", async ev => {
          ev.preventDefault();
          dropEl.classList.remove("over");
          let data = null;
          try { data = JSON.parse(ev.dataTransfer.getData("text/plain")); } catch { /* не наш дроп */ }
          if (!data || (data.type !== "Actor" && data.type !== "Token")) return;
          const uuid = data.uuid
            || (data.type === "Actor" && data.id ? `Actor.${data.id}` : null)
            || (data.type === "Token" && data.sceneId && data.tokenId
                  ? `Scene.${data.sceneId}.Token.${data.tokenId}` : null);
          if (!uuid) return;
          const doc = await fromUuid(uuid).catch(() => null);
          const candidate = doc?.actor ?? doc;
          const why = ritualAssistantRejection(candidate, { ritualist: actor, list: assistantList });
          if (why) { ui.notifications?.warn(why); return; }
          assistantList = addAssistant(assistantList, candidate);
          update();
        });
      }
      if (listEl) {
        listEl.addEventListener("click", ev => {
          const btn = ev.target.closest?.("[data-act]");
          if (!btn || btn.disabled) return;
          const { act, uuid } = btn.dataset;
          if (act === "remove") {
            assistantList = removeAssistant(assistantList, uuid);
          } else {
            const res = setAssistantRole(assistantList, uuid,
              act === "reserve" ? ROLE_RESERVE : ROLE_PRIMARY,
              { fallbacks: lastD.fallbacks, reserveMax: lastD.reserveMax, qualifies: !!rowOf(uuid)?.ok });
            if (!res.ok) { ui.notifications?.warn(res.why); return; }
            assistantList = res.list;
          }
          update();
        });
        // Именно "input", не "change": клик по чекбоксу шлёт input, затем change, а input
        // всплывает к форме, чей update() перерисовывает список — к приходу change
        // старый чекбокс уже оторван и до этого слушателя событие не дойдёт.
        // Внутренний узел получает input раньше формы, состояние обновляется до перерисовки.
        listEl.addEventListener("input", ev => {
          const uuid = ev.target?.dataset?.sac;
          if (uuid == null) return;
          assistantList = setAssistantSacrificed(assistantList, uuid, !!ev.target.checked);
          update();
        });
      }
      form.addEventListener("change", update);
      form.addEventListener("input", update);
      update();
    }
  });
}
