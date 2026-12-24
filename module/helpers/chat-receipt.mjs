// module/helpers/chat-receipt.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Сообщения чата в виде «Чек»: лист на бросок, шапка с портретом и итогом.
//
//  Карточки публикуют около тысячи мест, и почти все собраны из одних блоков
//  (.roll-header, .roll-statline, .roll-outcome, см. test-card.mjs). Поэтому вид
//  задаётся здесь, при показе сообщения, а не на местах: в базе лежит прежняя
//  разметка, и старые сообщения мира выглядят так же, как новые.
//
//  Узлы карточки переставляются, а не создаются заново. Обработчики кнопок
//  (hooks.mjs) уже привязаны, и ищут они соседей через closest: кнопка обязана
//  остаться внутри своих .roll-dmg-hit-group, .roll-defense-section и
//  .wh-roll-result, а порядок .wh-apply-dmg-btn в карточке меняться не должен,
//  по нему урон применяет Мастер (combat/damage-relay.mjs).
//
//  Вид — styles/ui/chat.css, макет — design/mockups/chat/chat-variants.html (Б).
// ════════════════════════════════════════════════════════════════════════════

import { splitBiName } from "./bi-name.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";

const NS = "warhammer-dbc";

// ── Разбор текста (без DOM) ───────────────────────────────────────────────────

// Эмодзи и те значки старого набора, что служат украшением. Стрелки, ✓ и ✖ сюда
// не входят: ими карточки говорят («Душитель ↔ Жертва», направление разлёта).
const PICTOGRAM = "[\\u{1F000}-\\u{1FAFF}\\u231A-\\u23FF\\u25AB\\u2600-\\u2604\\u2615\\u2620-\\u2623\\u2639-\\u263A"
  + "\\u2668\\u2692-\\u26D4\\u271A\\u2726-\\u2728\\u2734\\u2744\\u2763-\\u2764\\u2B50\\u3030]";
const PICTOGRAM_RE = new RegExp(`${PICTOGRAM}[\\uFE0E\\uFE0F]?(?:\\u200D${PICTOGRAM}[\\uFE0E\\uFE0F]?)*\\s?`, "gu");

export const stripPictograms = text => String(text ?? "").replace(PICTOGRAM_RE, "").replace(/\uFE0F/g, "");

/** Заголовок карточки: без эмодзи, без повтора имени говорящего (names: токен, лист), из двойного имени — русское. */
export function shortTitle(title, ...names) {
  let t = stripPictograms(title).replace(/\s+/g, " ").trim().replace(/^[^\p{L}\p{N}«"(+−-]+/u, "");
  for (const name of names) {
    if (name && t.endsWith(` — ${name}`)) t = t.slice(0, -name.length - 3);
    else if (name && t.startsWith(`${name} — `)) t = t.slice(name.length + 3);
  }
  t = t.replace(/^[A-Z]{1,3} — (?=\S)/, "");
  return t.split(/( — | → |: )/).map((s, i) => (i % 2 ? s : splitBiName(s).main)).join("").trim();
}

/** «Попадание — 6 степеней (2 попадания)» → слово, степени и остаток. null — исход без степеней. */
export function splitOutcome(text) {
  const t = String(text ?? "").replace(/\s+/g, " ").trim();
  const m = t.match(/^([^—(]{2,40}?)\s*(?:—\s*(\d+ степен[а-яё]*)|\((\d+ степен[а-яё]*)\))(.*)$/i);
  if (!m) return null;
  let rest = m[4].replace(/^[\s.,;:!—]+/, "").trim();
  if (/^\(.*\)$/.test(rest)) rest = rest.slice(1, -1);
  return { word: m[1].trim(), deg: m[2] ?? m[3], rest };
}

/** Вид карточки. title — заголовок без эмодзи, text — весь её текст, has(селектор) — есть ли такое в карточке. */
export function receiptKind({ title = "", text = "", flags = {}, has = () => false }) {
  if (/^Урон →/.test(title) || has(".horde-dmg")) return "damage";
  // Без Феномена карточку психотеста выдаёт только строка «mPR 4 → эPR 5».
  if (flags.psyManifest || /mPR \d+ → эPR/.test(text) || has(".psy-phenomenon, .psy-peril, .psy-warpshock")) return "psy";
  if (/^(Уклонение|Парирование|Вираж|Отскок)/.test(title)) return "defense";
  if (flags.attack || has(".wh-apply-dmg-btn")) return "attack";
  return "test";
}

/** Кому видно сообщение, словами. userOf(id) — пользователь мира. */
export function seenBy({ whisper = [], blind = false }, userOf) {
  if (blind) return "Слепой бросок, результат у Мастера";
  const users = whisper.map(userOf).filter(Boolean);
  if (!users.length) return "";
  const players = users.filter(u => !u.isGM).map(u => u.name);
  if (!players.length) return "Видит только Мастер";
  if (users.length > players.length) return `Видят только ${players.join(", ")} и Мастер`;
  return `${players.length > 1 ? "Видят" : "Видит"} только ${players.join(", ")}`;
}

/** Начало длинного текста: первое предложение, а длинное обрезается по слову. */
export function firstSentence(text, max = 90) {
  const t = String(text ?? "").replace(/\s+/g, " ").trim();
  // Конец предложения — точка перед заглавной; «стр. 34» и «Ag. 5» так не рвутся.
  const s = t.match(/^.+?[.!?](?=\s+[А-ЯЁA-Z«]|$)/)?.[0] ?? t;
  return s.length <= max ? s : `${s.slice(0, max).replace(/\s+\S*$/, "").replace(/[\s.,;:—]+$/, "")}…`;
}

/** Тон «Чека» вместо цвета, который на тёмном листе не прочесть; светлые цвета остаются (""). */
export function darkTone(color) {
  const [r, g, b] = String(color ?? "").match(/^rgb\((\d+), (\d+), (\d+)\)$/)?.slice(1).map(Number) ?? [];
  if (r === undefined || 0.3 * r + 0.59 * g + 0.11 * b > 140) return "";
  if (g > r) return "plus";
  if (r > 150 && g > r * 0.5) return "warn";
  return r > g * 2 ? "minus" : "mid";
}

export function clockText(timestamp) {
  if (!timestamp) return "";
  const d = new Date(timestamp);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

// ── Раскладка узлов ───────────────────────────────────────────────────────────

/** Карточки со своим корнем и своим заголовком рядом с общей .wh-roll-result. */
const ROOTS = [
  [".wh-roll-result", ".roll-header"],
  [".wh-dp-card", ".wh-dp-card-h"],
  [".wh-poss-card", ".wh-poss-card-h"],
  [".wh-craft-msg", ".wh-craft-msg-head"],
  [".wh-shield-msg", ".shield-msg-header"],
  [".wh-sess-chat-card", ".wh-sess-chat-title"]
];
const GOD_CARDS = ".wh-dp-card, .wh-poss-card";
const DEFAULT_IMG = "icons/svg/mystery-man.svg";
const FOLD_FROM = 150;

const make = (tag, cls = "", text = "") => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
};
const textOf = el => String(el?.textContent ?? "").replace(/\s+/g, " ").trim();

/** Свёрнутый текст: видна строка с названием и числом таблицы, остальное по нажатию. */
function foldInto(host, { name, num = "", body, plain = false }) {
  // plain — видно начало самого текста; в раскрытом виде оно не повторяется.
  const box = make("details", plain ? "wr-rule wr-plain" : "wr-rule"), head = make("summary");
  head.append(make(plain ? "span" : "b", "wr-name", name));
  if (num) head.append(make("span", "wr-n", num));
  box.append(head);
  host.prepend(box);
  box.append(...body);
  return box;
}

/** Портрет говорящего: у персонажа игрока — с листа, у прочих — с токена, который и так виден на сцене. */
function faceOf(actor, message) {
  const s = message.speaker ?? {};
  const token = s.token ? globalThis.game?.scenes?.get(s.scene)?.tokens?.get(s.token) : null;
  const src = actor?.hasPlayerOwner ? actor.img : (token?.texture?.src ?? actor?.prototypeToken?.texture?.src);
  if (!src || src === DEFAULT_IMG || /\.(webm|mp4|m4v)$/i.test(src)) return null;
  const img = make("img", "wr-face");
  img.src = src; img.alt = ""; img.loading = "lazy";
  return img;
}

/** Число броска, Порог и подпись режима уходят из статлинии в шапку. Прочие ячейки остаются в карточке. */
function takeStats(root) {
  const out = { num: "", of: "", mode: "", why: "" };
  const line = root.querySelector(".roll-statline");
  for (const cell of line?.querySelectorAll(".roll-stat") ?? []) {
    const label = textOf(cell.querySelector("label")), value = textOf(cell.querySelector("b"));
    if (label === "Бросок" && /^\d+$/.test(value) && !out.num) {
      out.num = value;
      const note = cell.querySelector(".roll-reroll-note");
      if (note) { note.classList.add("wr-line"); line.after(note); }
    } else if (label === "Порог" && out.num && !out.of) { out.of = value; out.why = cell.title; }
    else if (label === "Режим" && !out.mode) out.mode = value;
    else continue;
    cell.remove();
  }
  if (line && !line.children.length) line.remove();
  const dice = root.querySelector(".roll-dice");
  const old = !out.num && dice?.children.length === 1 ? textOf(dice).match(/^Бросок:\s*(\d+)$/)?.[1] : "";
  if (old) { out.num = old; dice.remove(); }
  return out;
}

/** Строка исхода: слово слева, степени справа. Возвращает тон для числа в шапке. */
function layOutcome(root) {
  const outcome = [...root.querySelectorAll(".roll-outcome")].find(o => o.querySelector(":scope > .roll-success, :scope > .roll-failure"));
  if (!outcome) return "";
  const tone = outcome.querySelector(":scope > .roll-success") ? "p" : "m";
  const span = outcome.firstElementChild;
  const split = outcome.children.length === 1 && !span.children.length ? splitOutcome(outcome.textContent) : null;
  if (split) {
    span.textContent = split.word;
    outcome.replaceChildren(span, make("span", "wr-deg", split.deg));
    if (split.rest) outcome.after(make("p", "wr-line", split.rest));
  }
  const crit = root.querySelector(".roll-crit");
  if (crit && textOf(crit).length < 40 && !crit.querySelector("button")) {
    crit.textContent = stripPictograms(textOf(crit)).replace(/!$/, "");
    // «Успех» рядом с «Критический Успех» ничего не добавляет.
    if (split && /^(Успех|Провал)$/.test(split.word)) span.replaceWith(crit);
    else outcome.append(crit);
  }
  outcome.classList.add("wr-out", `wr-${tone}`);
  root.prepend(outcome);
  return tone;
}

/** Подпись кнопки урона: название слева, число справа. Число остаётся тем же <b>: его правят «Кубик на Успехи» и Искры. */
function layApplyButton(btn, many, placeShown) {
  // У психосил на кнопке один текст: «11 → Торс».
  const psy = !btn.children.length && textOf(btn).match(/^(?:Применить урон: )?(\d+) → (.+)$/);
  if (psy) {
    btn.title ||= textOf(btn);
    const label = many ? psy[2] : placeShown ? "Применить урон" : `Применить урон: ${psy[2]}`;
    btn.replaceChildren(make("span", "", label), make("b", "", psy[1]));
    return;
  }
  const b = btn.querySelector(":scope > b"), before = btn.firstChild;
  if (!b || before?.nodeType !== 3) return;
  const loc = b.nextSibling?.nodeType === 3 ? b.nextSibling : null;
  const place = String(loc?.textContent ?? "").replace("→", "").trim();
  const label = before.textContent.replace(/[\d\s:]+$/, "").trim() || place;
  btn.title ||= textOf(btn);
  before.replaceWith(make("span", "", many && place ? place : label));
  loc?.remove();
  btn.append(b);
}

/** Атака: попадания, защита и урон на виду, прочие действия и справка по оружию свёрнуты. */
function layAttack(root) {
  const hits = [...root.querySelectorAll(".roll-hit-line")];
  const groups = [...root.querySelectorAll(".roll-dmg-hit-group")];
  const many = groups.length > 1, placeShown = !!root.querySelector(".roll-hit-loc");
  for (const btn of root.querySelectorAll(".wh-apply-dmg-btn")) layApplyButton(btn, many, placeShown);
  // Очередь: места и числа уже стоят на кнопках урона, строка попадания остаётся, если в ней есть что-то ещё.
  if (many) for (const line of hits) if (!line.querySelector(".roll-hit-extra")) line.remove();
  for (const line of hits) line.querySelector(".roll-hit-idx")?.classList.toggle("wr-off", hits.length === 1);

  const free = [...root.querySelectorAll(".wh-free-shot-btn, .wh-mount-hit-btn, .wh-soulburn-btn")];
  const loose = many ? free.filter(el => !el.closest(".roll-dmg-hit-group")) : [];
  if (loose.length) {
    const box = make("details", "wr-more");
    box.append(make("summary", "", "Ещё действия"), ...loose);
    groups.at(-1).after(box);
  }
  for (const group of groups) {
    const extra = [...group.children].filter(el => !el.matches(".wh-apply-dmg-btn"));
    // Действия, не привязанные к попаданию, лежат здесь же, когда попадание одно.
    if (!many) extra.push(...free.filter(el => el.parentElement !== group));
    if (!extra.length) continue;
    const box = make("details", "wr-more");
    box.append(make("summary", "", many ? "Ещё" : "Ещё действия"), ...extra);
    group.append(box);
  }

  const info = [...root.querySelectorAll(":scope > .roll-technique-block, :scope > .roll-note-collapsible, :scope > .roll-dice-details")];
  const place = hits.length ? root.querySelector(":scope > .roll-location") : null;
  if (place) info.push(place);
  if (info.length) {
    const box = make("details", "wr-more");
    box.append(make("summary", "", "Приём, свойства и кубы"));
    for (const el of info) {
      // Внутри одного свёрнутого блока вторая ступень раскрытия лишняя.
      if (el.tagName === "DETAILS") el.open = true;
      box.append(el);
    }
    root.append(box);
  }
  const dmg = root.querySelector(":scope > .roll-damage-section");
  if (dmg) root.querySelector(":scope > .wr-out")?.after(dmg);
}

/** Урон: в шапке потеря Ран, первой строкой было и стало, ниже откуда и что поглощено. */
function layDamage(root) {
  const section = root.querySelector(".roll-damage-section");
  // У Орды вместо Ран Магнитуда, и число стоит в строке исхода.
  const lost = textOf(section?.querySelector(".roll-hit-dmg-bad")) || (textOf(root).match(/Пробито: −(\d+)/)?.[1] ?? "");
  if (!section) return { num: "", tone: "" };
  section.querySelector(".roll-hit-dmg-bad")?.closest(".roll-hit-line")?.remove();
  const wounds = section.querySelector(".roll-damage-meta");
  if (textOf(wounds) === "Урон поглощён полностью") wounds.remove();
  root.querySelector(":scope > .wr-out")?.after(section);
  if (!root.querySelector(":scope > .wr-out")) root.prepend(section);
  return lost ? { num: `−${lost}`, tone: "m" } : { num: "0", tone: "p" };
}

/** Феномен и Прорыв: название и число таблицы строкой, текст под раскрытием. */
function layPhenomena(root) {
  for (const [cls, word] of [["psy-phen", "Феномен"], ["psy-peril", "Прорыв"]]) {
    for (const head of root.querySelectorAll(`.${cls}-header`)) {
      const box = head.parentElement, name = box.querySelector(`.${cls}-name`), text = box.querySelector(`.${cls}-text`);
      if (!name || !text) continue;
      const label = `${word}: ${shortTitle(name.textContent)}`;
      name.remove();
      foldInto(box, { name: label, num: textOf(head).match(/бросок (\d+)/)?.[1] ?? "", body: [head, text] });
    }
  }
}

/** Длинные тексты таблиц и памятки: видно первое предложение. Блоки с кнопками и полями не сворачиваются. */
function foldLong(root) {
  for (const label of root.querySelectorAll(".roll-damage-label")) {
    const text = label.nextElementSibling, name = textOf(label).replace(/:$/, "");
    if (!text?.matches(".roll-threshold") || text.querySelector("button, input, select")) continue;
    if (textOf(text).length < FOLD_FROM / 2) continue;
    const host = make("div");
    label.before(host);
    const roll = name.match(/^(.+?)\s*\((.+?)\)$/);
    const num = roll?.[2].match(/=\s*(\d+)$/)?.[1] ?? "";
    const body = [text];
    if (roll) body.unshift(make("p", "wr-line", `Бросок: ${roll[2]}`));
    foldInto(host, { name: `${roll?.[1] ?? name}: ${firstSentence(textOf(text), 60)}`, num, body });
    label.remove();
  }
  for (const el of root.querySelectorAll(".roll-threshold, .roll-crit-effect, .roll-defense-note, .roll-wprop-note, .roll-allout-note, .rf-text")) {
    if (el.closest("details") || el.querySelector("button, input, select, details, .roll-threshold")) continue;
    if (textOf(el).length <= FOLD_FROM) continue;
    const body = make("div");
    body.append(...el.childNodes);
    foldInto(el, { name: firstSentence(stripPictograms(textOf(body))), body: [body], plain: true });
  }
}

/** Эмодзи из подписей карточки. Кнопка из одного значка остаётся как есть, иначе она опустеет. */
function dropPictograms(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const next = stripPictograms(node.data);
    if (next === node.data || node.parentElement.closest(".roll-item-description")) continue;
    if (next.trim() || textOf(node.parentElement) !== node.data.replace(/\s+/g, " ").trim()) node.data = next;
  }
}

/** Цвета и мелкий кегль, вписанные в карточку под прежний светлый фон, — в тона «Чека». */
function dropInlineTones(root) {
  for (const el of root.querySelectorAll("[style]")) {
    if (el.closest("svg")) continue;
    const tone = darkTone(el.style.color);
    if (tone) el.style.color = `var(--wr-${tone})`;
    if (parseFloat(el.style.fontSize) < 1) el.style.fontSize = "13px";
    if (Number(el.style.opacity || 1) < 1) { el.style.opacity = ""; if (!el.style.color) el.style.color = "var(--wr-mid)"; }
  }
}

/** «Уклонение (-10)» → «Уклонение» и число справа. */
function layDefenseButtons(root) {
  const hint = root.querySelector(".roll-defense-section .roll-head-hint")?.closest(".roll-section-head");
  for (const btn of root.querySelectorAll(".wh-dodge-btn, .wh-parry-btn")) {
    const m = textOf(btn).match(/^(.+?)\s*\(([+-]?\d+)\)$/);
    if (m && !btn.children.length) btn.replaceChildren(make("span", "", m[1]), make("b", "", m[2].replace("-", "−")));
    if (hint) btn.title ||= "Выберите токен защищающегося";
  }
}

const EMOJI_ICON = [["skull", /[💀☠]/u], ["blood", /[🩸💉]/u], ["fire", /[🔥♨]/u], ["shield", /🛡/u], ["bolt", /⚡/u],
  ["warp", /[🌀🔮👁]/u], ["sword", /[⚔🗡🔪🪓]/u], ["burst", /💥/u], ["target", /🎯/u], ["heart", /[🩹💊🫀]/u],
  ["warn", /⚠/u], ["gear", /[⚙🦾🔧🔩]/u], ["crown", /[⚜👑]/u]];

/** Очки Бесчестия: «Осталось: 1 / 2» точками. Больше десяти точек не прочесть, там остаётся число. */
function layPips(root) {
  for (const row of root.querySelectorAll(".wh-dp-card-r")) {
    const m = textOf(row).match(/Осталось(?: Очков Бесчестия)?: (\d+) \/ (\d+)/);
    if (!m || Number(m[2]) > 10) continue;
    const pips = make("span", "wr-pips");
    pips.setAttribute("role", "img");
    pips.setAttribute("aria-label", `Осталось Очков Бесчестия: ${m[1]} из ${m[2]}`);
    pips.title = textOf(row);
    for (let i = 0; i < Number(m[2]); i++) pips.append(make("i", i < Number(m[1]) ? "on" : ""));
    row.replaceChildren(pips);
    row.classList.add("wr-pips-row");
  }
}

/** Карточка системы: лист с шапкой, а если броска в ней нет, пунктирная полоска. */
function layCard(message, li, root, headSel) {
  const flags = message.flags?.[NS] ?? {};
  const head = root.querySelector(headSel);
  const icon = head?.querySelector("svg, img, .wh-dp-card-sigil") ?? null;
  head?.querySelector(".horde-chip")?.remove();
  const raw = textOf(head);
  const god = root.matches(GOD_CARDS);
  const plain = stripPictograms(raw).trim();
  const kind = god ? "infamy" : receiptKind({ title: plain, text: textOf(root), flags, has: s => root.matches(s) || !!root.querySelector(s) });

  let { num, of, mode, why } = takeStats(root);
  let tone = layOutcome(root), who = message.alias ?? "", title = shortTitle(raw, who, message.speakerActor?.name);
  let actor = message.speakerActor ?? null;
  if (kind === "damage") {
    const dmg = layDamage(root);
    if (dmg.num) ({ num, tone } = dmg);
    // Карточку урона публикует «Система»; чей урон — во флаге, у старых — в заголовке.
    actor = (flags.damageTo && globalThis.fromUuidSync?.(flags.damageTo)) || null;
    who = plain.replace(/^Урон →\s*/, "");
    title = "Получает урон";
  }
  if (kind === "attack" || root.querySelector(".wh-apply-dmg-btn")) layAttack(root);
  if (god) { num ||= root.dataset.num ?? ""; layPips(root); }
  layPhenomena(root);
  layDefenseButtons(root);
  foldLong(root);
  for (const el of root.querySelectorAll(":scope > .roll-dice-details")) root.append(el);
  dropPictograms(root);
  dropInlineTones(root);

  const sheet = !!num || !!root.querySelector(":scope > .wr-out") || kind === "attack" || god;
  li.classList.add("wr", sheet ? "wr-sheet" : "wr-strip", `wr-${kind}`);
  if (god) for (const v of ["--gc", "--gc2"]) li.style.setProperty(v, root.style.getPropertyValue(v));

  const target = flags.attack?.targetUuid ? globalThis.fromUuidSync?.(flags.attack.targetUuid) : null;
  const small = [who, target?.name ? ` → ${target.name}` : ""].join("");
  // «Рукопашная» и «Цель» ничего не говорят сверх заголовка, а строка узкая.
  const modeText = /^(Рукопашная|Цель|Одиночный)$/.test(mode) || title.includes(mode) ? "" : mode;
  head?.remove();
  if (icon) icon.classList.add("wr-ico");
  return {
    title: title || who, full: raw, small: title ? small : "", mode: modeText, num, of, why, tone,
    face: sheet ? faceOf(actor, message) : null,
    icon: sheet ? (god ? icon : null) : (icon ?? iconFor(raw))
  };
}

function iconFor(title) {
  const name = EMOJI_ICON.find(([, re]) => re.test(title))?.[0] ?? "spark";
  const box = make("span", "wr-ico");
  box.innerHTML = rollIcon(name);
  return box;
}

/** Свободный бросок: формула в заголовке, сумма справа, кубы строкой. */
function layDice(message, li, content) {
  li.classList.add("wr", "wr-sheet", "wr-test");
  const rolls = [...content.querySelectorAll(":scope > .dice-roll")];
  const visible = message.isContentVisible !== false;
  const formula = rolls.map(r => textOf(r.querySelector(".dice-formula"))).join("; ");
  const total = visible ? rolls.map(r => textOf(r.querySelector(".dice-total"))).join("; ") : "?";
  const flavor = visible ? textOf(li.querySelector(".flavor-text")) : "";
  const body = make("div", "wr-roots");
  if (visible) {
    const dice = rolls.flatMap(r => [...r.querySelectorAll(".dice-rolls .roll")]);
    if (flavor && flavor !== formula) body.append(make("p", "wr-line", formula));
    if (dice.length) {
      const row = make("div", "wr-dice");
      row.append(make("span", "", "Выпало"));
      const cubes = make("span", "wr-cubes");
      for (const d of dice) { const c = make("i", d.className.replace(/\broll\b/, "").trim(), textOf(d)); cubes.append(c); }
      row.append(cubes);
      body.append(row);
    }
  }
  content.replaceChildren(body);
  return { title: (flavor || formula) || "Бросок", full: formula, small: message.alias ?? "", num: total, tone: visible ? "" : "w",
    face: faceOf(message.speakerActor ?? null, message) };
}

/** Шапка: портрет или значок, имя, заголовок, число. Имя и кнопка удаления остаются узлами Foundry. */
function buildHeader(li, header, message, info) {
  const content = li.querySelector(".message-content");
  const sender = header.querySelector(".message-sender"), meta = header.querySelector(".message-metadata");
  const time = make("time", "wr-time", clockText(message.timestamp));
  if (message.timestamp) header.title = new Date(message.timestamp).toLocaleString("ru");
  meta?.prepend(time);
  header.querySelector(".whisper-to")?.remove();
  const seen = seenBy(message, id => globalThis.game?.users?.get(id));
  if (!info) {
    const face = faceOf(message.speakerActor ?? null, message);
    if (face) header.prepend(face);
  } else {
    header.querySelector(".flavor-text")?.remove();
    const box = make("div", "wr-t"), title = make("b", "wr-title", info.title);
    if (info.full && info.full !== info.title) title.title = info.full;
    sender.textContent = info.small;
    if (info.mode) sender.append(make("span", "wr-mode", `${info.small ? ", " : ""}${info.mode}`));
    sender.title = textOf(sender);
    box.append(...(li.classList.contains("wr-strip") ? [title, sender] : [sender, title]));
    header.prepend(...[info.face ?? info.icon, box].filter(Boolean));
    if (info.num) {
      const num = make("div", "wr-num");
      num.append(make("b", info.tone ? `wr-${info.tone}` : "", info.num));
      if (info.of) { const of = make("small", "", `из ${info.of}`); of.title = info.why || ""; num.append(of); }
      box.after(num);
    } else li.classList.add("wr-timed");
  }
  if (seen) {
    const line = make("div", "wr-seen", seen);
    line.prepend(make("i", "fa-solid fa-lock"));
    content.prepend(line);
  }
  if (!textOf(content) && !content.querySelector("button, input, img, svg")) li.classList.add("wr-bare");
}

/** Разложить сообщение в «Чек». Повторный вызов на том же узле ничего не делает. */
export function layoutChatMessage(message, li) {
  const header = li?.querySelector?.(".message-header"), content = li?.querySelector?.(".message-content");
  if (!header || !content || li.classList.contains("wr")) return;
  for (const [rootSel, headSel] of ROOTS) {
    const root = content.querySelector(`:scope > ${rootSel}`);
    if (root) return buildHeader(li, header, message, layCard(message, li, root, headSel));
  }
  if (content.querySelector(":scope > .dice-roll")) return buildHeader(li, header, message, layDice(message, li, content));
  const spoken = Object.values(globalThis.CONST?.CHAT_MESSAGE_STYLES ?? {}).filter(v => v !== 0).includes(message.style);
  li.classList.add("wr", spoken ? "wr-say" : "wr-note");
  buildHeader(li, header, message, null);
}

export function registerChatReceipt() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    // Сбой раскладки не должен прятать сам бросок: карточка останется в прежнем порядке.
    try { layoutChatMessage(message, html); }
    catch (err) { console.error("Warhammer DBC | вид сообщения чата", err); }
  });
}
