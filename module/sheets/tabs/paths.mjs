// module/sheets/tabs/paths.mjs
//
// Пути Аэльдари на вкладке СПОСОБНОСТИ: список пройденных Путей с градацией у
// каждого. Таблицы живут в constants/aeldari-paths.mjs, а что показать —
// собирает character-context.mjs; здесь кнопки «＋», «✕» и сохранение выбора.
//
// Функция принимает актора, а не лист. Сворачивание панели осталось на листе:
// это состояние окна, а не актора.

import { AZURIANE_PATHS, PATH_GRADE_ORDER } from "../../constants/aeldari-paths.mjs";
import { APTITUDES } from "../../constants/characteristics.mjs";
import { followsOutcast, outcastAptitude } from "../../rules/outcast-aptitude.mjs";
import { aptitudesOf, setAptitudes } from "./advance.mjs";

/** Текущий список как массив (значение могло стать объектом после правок). */
function pathsOf(actor) {
  const v = actor.system.paths;
  if (Array.isArray(v)) return foundry.utils.deepClone(v);
  if (v && typeof v === "object") return Object.values(v);
  return [];
}

/** Записать Пути. Ушёл Путь Изгоя — уходит и Склонность, которую он давал; цены купленного остаются. */
async function setPaths(actor, paths) {
  const lost = followsOutcast(actor.system.paths) && !followsOutcast(paths) ? outcastAptitude(actor) : "";
  await actor.update({ "system.paths": paths });
  if (!lost) return;
  await setAptitudes(actor, aptitudesOf(actor).filter(k => k !== lost));
  ui.notifications?.info(`${actor.name} сошёл с Пути Изгоя: Склонность «${APTITUDES[lost] ?? lost}» ушла, цены купленного остались прежними.`);
}

export function activatePathListeners(html, actor) {
  html.find(".path-add-btn").click(async ev => {
    ev.preventDefault();
    const arr = pathsOf(actor);
    arr.push({ key: "", grade: "" });
    await actor.update({ "system.paths": arr });
  });
  html.find(".path-remove").click(async ev => {
    ev.preventDefault();
    const idx = parseInt(ev.currentTarget.dataset.index);
    const arr = pathsOf(actor);
    arr.splice(idx, 1);
    await setPaths(actor, arr);
  });

  const savePaths = async () => {
    const arr = [];
    html.find(".path-sel").each((_, el) => {
      const i = parseInt(el.dataset.index);
      if (!arr[i]) arr[i] = { key: "", grade: "" };
      arr[i].key = el.value;
    });
    html.find(".path-grade").each((_, el) => {
      const i = parseInt(el.dataset.index);
      if (!arr[i]) arr[i] = { key: "", grade: "" };
      arr[i].grade = el.value;
    });
    // При смене пути сбрасываем градацию на первую доступную
    html.find(".path-sel").each((_, el) => {
      const i = parseInt(el.dataset.index);
      const path = AZURIANE_PATHS[el.value];
      if (path && arr[i] && !path.grades?.[arr[i].grade]) {
        arr[i].grade = PATH_GRADE_ORDER.find(g => path.grades?.[g]) || "";
      }
    });
    await setPaths(actor, arr);
  };
  html.find(".path-sel, .path-grade").on("change", savePaths);
}
