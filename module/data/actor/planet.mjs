// module/data/actor/planet.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ПЛАНЕТА — отдельный актор (Книга Пустоты v4, ответ Сергея 6А на V6-1).
//  Поля те же, что у тела celestialBody (data/item/celestial-body.mjs), чтобы
//  генератор, доход колонии и лист читали одно и то же; плюс systemUuid —
//  Звёздная система, в которой планета лежит. Обратная связь: у тела-отметки
//  в системе system.planetUuid (apps/planet-actor.mjs).
// ════════════════════════════════════════════════════════════════════════════

import { CelestialBodyData } from "../item/celestial-body.mjs";

export class PlanetData extends foundry.abstract.TypeDataModel {

  /** @override */
  static defineSchema() {
    const { StringField } = foundry.data.fields;
    const schema = CelestialBodyData.defineSchema();
    delete schema.planetUuid;
    return { ...schema, systemUuid: new StringField({ initial: "", label: "Звёздная система" }) };
  }
}
