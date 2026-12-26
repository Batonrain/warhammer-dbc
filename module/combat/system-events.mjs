// module/combat/system-events.mjs
// «Оживление системы» (Книга Пустоты v4, гл. XV «События»). Кнопки нет (лист
// системы за UI), команда:
//   game.warhammerDBC.starSystemEvent(система)                  — событие по Таблице Событий
//   game.warhammerDBC.starSystemEvent(система, { returning: true }) — возвращение через месяц: событие на 8+
// Новая аномалия добавляется в систему сама; Заселение и Уничтожение карточка
// предлагает ГМу (тело выбрано по правилам книги), применяются кнопками листа.

import { rollSystemEvents, rollReturnEvents, SYSTEM_EVENTS } from "../rules/anomaly-gen.mjs";
import { generateAnomaly } from "../constants/star-system.mjs";
import { postTestCard } from "../helpers/test-card.mjs";

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const pickOne = arr => arr[Math.floor(Math.random() * arr.length)];
const HABITABLE = ["liquidWater", "limitedEcosystem", "verdant"];
const populated = b => b.system.allegiance !== "abandoned" && (!!(b.system.population?.species && !["", "нет"].includes(b.system.population.species))
  || (b.system.allegiance && !["", "unknown"].includes(b.system.allegiance)));

export async function starSystemEvent(system, { returning = false } = {}) {
  if (system?.type !== "starSystem") return ui.notifications.warn("Укажите актора звёздной системы.");
  const events = returning ? rollReturnEvents() : rollSystemEvents();
  const bodies = system.items.filter(i => i.type === "celestialBody");
  const lines = [];
  if (!events.length) lines.push(`<div class="roll-threshold">За время отсутствия в системе ничего не произошло.</div>`);
  for (const ev of events) {
    let text = "";
    if (ev === "anomaly") {
      const avoid = new Set(bodies.map(b => b.name));
      const primary = bodies.find(b => b.system.bodyType === "star");
      const [it] = await system.createEmbeddedDocuments("Item", [generateAnomaly({ avoid, parentId: primary?.id || "" })], { keepId: true });
      text = `добавлена «${esc(it?.name)}» (суть — в заметках МИ тела). Персонажи заметят её признаки при следующем визите.`;
    } else if (ev === "colonize") {
      const free = bodies.filter(b => ["planet", "moon"].includes(b.system.bodyType) && !populated(b));
      const target = pickOne(free.filter(b => HABITABLE.includes(b.system.habitability))) || pickOne(free);
      text = target ? `фракция системы занимает «${esc(target.name)}» (кнопка «Заселить» на листе тела).` : "свободных тел нет — по решению МИ фракция захватывает чужое.";
    } else {
      const target = pickOne(bodies.filter(populated));
      text = target ? `гибнет «${esc(target.name)}»; виновника выбирает МИ (кнопка «Уничтожить цивилизацию» на листе тела).` : "заселённых тел нет — ничего не гибнет.";
    }
    lines.push(`<div class="roll-threshold"><b>${SYSTEM_EVENTS[ev]}:</b> ${text}</div>`);
  }
  return postTestCard(system, { icon: "🌌", title: `${esc(system.name)}: события в системе`, lines },
    { whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id), ignoreRollMode: true });
}
