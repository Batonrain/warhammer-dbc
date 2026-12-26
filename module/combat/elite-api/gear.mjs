// module/combat/elite-api/gear.mjs
// Помощники скриптов кнопок снаряжения (справка Аудита «Снаряжение» С-3б,
// core стр. 243). Всё, что экспортировано в API, видно коду kind:"script"-записей
// Конструктора по имени ключа (module/apps/item-script.mjs → ELITE_SCRIPT_API).
// Имена ключей не должны повторять имена из item-script.mjs.

import { useSignum } from "../signum.mjs";
import { cruelSunActivationBlock } from "../../rules/cruel-sun.mjs";
import { useVortexPendant, useGoldenEye, useNamtharThorn, useNightmarescope } from "../psychic-gear.mjs";
import { useNightmareChoir } from "../body-gear.mjs";
import { useExtinguisherCharge } from "../extinguisher.mjs";
import { useCaltrops } from "../caltrops.mjs";
import { useGlimmerstone } from "../glimmerstone.mjs";
import { useCleansingSalts } from "../cleansing-salts.mjs";
import { dedicateExaltedIcon, pickTzeentchFlameBearer } from "../exalted-icon.mjs";
import { toggleChaosThrone, chaosThroneExtraTurn, feedChaosThrone } from "../chaos-throne.mjs";
import { armForceRod, dischargeForceRod, ventForceRod } from "../force-rod.mjs";
import { ejectChempack } from "../chem-ammo.mjs";

export const API = {
  // Сигнум: подсветить цель
  useSignum,
  // Жестокое Солнце: отказ включения без Порчи 60+
  cruelSunActivationBlock,
  // Вихревая Подвеска, Золотой Глаз, Шип Намтар, Кошмароскоп (combat/psychic-gear.mjs)
  useVortexPendant, useGoldenEye, useNamtharThorn, useNightmarescope,
  // Кошмарный Хор (combat/body-gear.mjs)
  useNightmareChoir,
  // Тушитель (combat/extinguisher.mjs, core стр. 261)
  useExtinguisherCharge,
  // Чеснок (combat/caltrops.mjs, core стр. 261)
  useCaltrops,
  // Проблескамень (combat/glimmerstone.mjs, core стр. 261)
  useGlimmerstone,
  // Рабский Ошейник: взлом замка (combat/slave-collar.mjs) — лениво, модуль тянет карточки и урон.
  hackSlaveCollar: async (...a) => (await import("../slave-collar.mjs")).hackSlaveCollar(...a),
  // Бесконечная Хватка: Оружие Наследия в руку (combat/endless-grasp.mjs).
  callLegacyWeapon: async (...a) => (await import("../endless-grasp.mjs")).callLegacyWeapon(...a),
  // Очищающие Соли (combat/cleansing-salts.mjs, core стр. 261)
  useCleansingSalts,
  // Возвышенная Икона: посвятить Богу (combat/exalted-icon.mjs, core стр. 262)
  dedicateExaltedIcon,
  // Икона Тзинча: кто несёт варп-пламя (М2А) — командир выбирает себя или чемпиона.
  pickTzeentchFlameBearer,
  // Трон Хаоса: у трона, доп. Ход, подпитка щита (combat/chaos-throne.mjs, core стр. 260)
  toggleChaosThrone, chaosThroneExtraTurn, feedChaosThrone,
  // Психосиловой Жезл: взвести, разрядить, спустить (combat/force-rod.mjs, core стр. 262)
  armForceRod, dischargeForceRod, ventForceRod,
  // Химпак: извлечь полуразряженную батарею для броска (combat/chem-ammo.mjs, core стр. 204)
  ejectChempack,
  // Клеть Нерождённых: метнуть плод, отрастить ритуалом (combat/neverborn-cage.mjs, core стр. 251)
  throwCageFruit: async (...a) => (await import("../neverborn-cage.mjs")).throwCageFruit(...a),
  regrowCageFruit: async (...a) => (await import("../neverborn-cage.mjs")).regrowCageFruit(...a)
};
