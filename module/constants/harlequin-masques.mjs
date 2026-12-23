// ════════════════════════════════════════════════════════════════════════
//  Маски (труппы) Арлекинов. Игрок выбирает ОДНУ маску на вкладке «Досье».
//  Маска даёт бонусы характеристик (chars) и особый эффект (special).
//  Это «Маска Арлекин» из справочника (не путать с выбором Мириады Масок —
//  Света/Сумерек/Ночи, который входит в Черту Myriad Masks).
// ════════════════════════════════════════════════════════════════════════

import { tipAttrs } from "../helpers/mod-text.mjs";

export const HARLEQUIN_MASQUES = [
  { id: "endlessSong", label: "Маска Непрекращающейся Песни", chars: "+5 I, +3 W",
    special: "Peer (Мир-Корабль Ультве, Саламандры); Common Lore (Nocturne)+10, Linguistics (Nocturnal), Trade (Armourer, Weaponsmith)+10. Известна трагедия Двух Потерянных Примархов (а Великому Арлекину маски — судьба одного из них)." },
  { id: "endlessDance", label: "Маска Танца Без Конца", chars: "+5 A, +3 WS",
    special: "Common Lore (Orthos)+30, Forbidden Lore (Daemons, SarcemBelach, Warp, Xenos (Tyranid, Ork))+30, Navigation (Stellar)+20. Hatred ко всем не-эльдарам, вторгшимся в Паутину. Известны кратчайшие маршруты Паутины; в бою на территории Паутины +2 Очка Судьбы." },
  { id: "sleepingShadow", label: "Маска Спящей Тени", chars: "+5 I, +3 P",
    special: "Hatred (Адептус Механикус, Некроны), Common Lore (Tech)+20, Forbidden Lore (Mechanicum, Xenos (Necron))+20. Известны принципы техники некрон/Империума (саботаж). +I.b к урону против некронов." },
  { id: "frozenStars", label: "Маска Замёрзших Звёзд", chars: "+5 WS, +5 BS, −5 F",
    special: "Hatred (Все не-эльдары), Common Lore (Сегментум Ультима…)+20, Forbidden Lore (Mon-Keigh, Xenos (Tau, Tyranid, Kroot, Necron, Ork, Genestealer, Votann))+20. Мириада Света: 1/бой бесплатно спастись от гибели; Мириада Сумерек: психосилы игнорируют Blunted/Парий/Тень-в-Варпе; Мириада Ночи: за Очко Судьбы +1d10 к попаданию (если убило — Очко возвращается; 1 раз на попадание)." },
  { id: "midnightSorrow", label: "Маска Полуночной Печали", chars: "+5 W, +3 T",
    special: "Hatred (Хаос, Варп), Forbidden Lore (Daemons, Warp)+30. Нельзя менять маску; почти не общается. Реквизиция Камней Душ как R3, дробление на 99 осколков; заключение демона (ниже Высшего) при ранах ≤0 — тест Trade (Dancer)(W)+30 vs W−10. Высший+ требует полный Камень Душ (−40 к тесту; демону +Inf.b×5)." },
  { id: "reaperMirth", label: "Маска Веселья Жнеца", chars: "+5 BS, +3 F",
    special: "Enemy (Империум, Культ Механикум), Forbidden Lore (Xenos (Tyranid))+20. Защищает экзодитские миры. Мириада Света/Сумерек: ещё +5 F; Мириада Ночи: элитный архетип Шут Смерти дешевле на −1500 опыта." },
  { id: "reflectedSunset", label: "Маска Отражённого Заката", chars: "+5 W, +3 WS",
    special: "Peer (Слаанеш). Демоны Слаанеш относятся с интересом/«уважением» (могут пощадить); чемпионы Слаанеш ищут боя. Против демонов/последователей Слаанеш: в начале хода тест Trade (Dancer)−30, успехи копятся; набрав 6 — +1 Очко Судьбы." },
  { id: "shatteredMirage", label: "Маска Разбитого Миража", chars: "+5 WS, +3 A",
    special: "Peer (Ведьмы Комморага). Доступны элитные архетипы категории Ведьмы (Друкхари), их цена −500 опыта. Можно пользоваться артефактами/услугами гемункулов и Мандрагор; можно создать Мандрагора-Арлекина." },
  { id: "silentShroud", label: "Маска Безмолвного Покрова", chars: "+5 A, +3 P",
    special: "Бесшумное передвижение и оружие (даже громкое — приглушено). Пока молчит — носитель и его тех-снаряжение необнаружимы авгурами/псайканой и т.п. Телепатическая связь со всеми из той же маски на неограниченном расстоянии (нераспознаваема)." },
  { id: "twistedPath", label: "Маска Искажённого Пути", chars: "+5 F, +3 W",
    special: "Unnatural F = ½ Unnatural A. +20 на социальные тесты с не-Хаос/Тиранид/Некрон и снятие штрафа ксеноса (кроме Астартес). Мастер Труппы: после союза и войны — Charm (F)+30, за успех увести 10 союзников (не Астартес). Hatred и Enemy (Тысяча Сынов)." },
  { id: "hiddenPath", label: "Маска Скрытого Пути", chars: "+5 I, +3 F",
    special: "Всё оружие получает Hallucinogenic (3/+2) (если есть Toxic — Hallucinogenic = значению Toxic). +30 Deceive; эмоции/мысли нераспознаваемы. По целям под Hallucinogenic: +F.b урона после поглощения. Атакуя доверявших союзников (кроме арлекинов): +1d10 урона в первый раунд." }
];

export function buildMasqueOptions(selectedId) {
  let html = `<option value="">— не выбрана —</option>`;
  for (const m of HARLEQUIN_MASQUES) {
    const sel = m.id === selectedId ? " selected" : "";
    html += `<option value="${m.id}"${sel}${tipAttrs({ mods: m.chars, text: m.special })}>${m.label}</option>`;
  }
  return html;
}

export function getMasque(id) {
  return HARLEQUIN_MASQUES.find(m => m.id === id) || null;
}
