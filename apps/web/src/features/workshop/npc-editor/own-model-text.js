/*
 * «Своя модель» NPC (14.12.2026): слова окна по кодам главного процесса. Главный процесс отдаёт код отказа и числа отчёта,
 * а текст пишет окно — на языке человека (`tr`). Русские сообщения читателя файла наружу не доходят.
 */

import { tr } from "../../../locales/ui.js";

/* Пределы входа для строк «больше … МБ» и «больше … треугольников» (`apps/desktop/src/npc/custom/limits.js`). */
export const OWN_LIMIT_MEGABYTES = 96;
export const OWN_LIMIT_TRIANGLES = 300000;

const number = (value) => Number(value).toLocaleString();

/** Слова отказа по коду; чужой код — общий отказ. */
export function ownFailureText(code) {
  switch (code) {
    case "GLB_FORMAT":
      return tr(
        "Это не модель .glb или файл повреждён. Сохраните её как «glTF Binary (.glb)».",
      );
    case "GLB_VERSION":
      return tr(
        "Модель старой версии glTF. Пересохраните её как glTF 2 (.glb).",
      );
    case "GLB_COMPRESSED":
      return tr(
        "Модель сжата (Draco или meshopt). Сохраните .glb без сжатия: в Blender снимите галочку «Compression».",
      );
    case "GLB_EXTERNAL":
      return tr(
        "Картинки лежат отдельными файлами. Сохраните модель одним .glb с картинками внутри.",
      );
    case "GLB_LARGE":
      return tr(
        "Модель слишком тяжёлая: в ней слишком много точек или слишком большие картинки.",
      );
    case "GLB_TOO_HEAVY":
      return tr(
        "В модели больше {0} треугольников. Упростите её в редакторе и попробуйте снова.",
      ).replace("{0}", number(OWN_LIMIT_TRIANGLES));
    case "GLB_EMPTY":
      return tr("В модели нет ни одного треугольника.");
    case "NPC_CUSTOM_FLAT":
      return tr("У модели нет высоты: она плоская или пустая.");
    case "NPC_CUSTOM_HEAVY":
      return tr(
        "Модель не удалось упростить до нужного размера: слишком много мелких деталей. Объедините или уберите лишние части.",
      );
    case "NPC_CUSTOM_SKELETON":
      return tr(
        "В файлах игры не нашёлся скелет этого NPC: подгонять не по чему.",
      );
    case "NPC_OWN_EXT":
      return tr(
        "Нужен файл .glb. Другие форматы (.fbx, .obj, .gltf) пересохраните в Blender как «glTF Binary (.glb)».",
      );
    case "NPC_OWN_BIG":
      return tr(
        "Файл больше {0} МБ. Уменьшите картинки в модели и попробуйте снова.",
      ).replace("{0}", String(OWN_LIMIT_MEGABYTES));
    case "NPC_OWN_READ":
      return tr(
        "Файл не открылся. Проверьте, что он на месте и не занят другой программой.",
      );
    case "NPC_OWN_BUSY":
      return tr("Модель уже подгоняется. Дождитесь конца или отмените.");
    case "NPC_OWN_NONE":
      return tr("Сначала выберите файл модели.");
    case "NPC_OWN_FRAME":
      return tr(
        "Не удалось прочитать этого NPC из файлов игры. Проверьте, что GTA V Legacy подключена.",
      );
    case "NPC_OWN_GAME":
      return tr("GTA V Legacy пока не подключена.");
    case "NPC_OWN_UNKNOWN":
      return tr("Этого NPC нет в списке.");
    default:
      return tr(
        "Не получилось подогнать модель. Попробуйте другой файл или пересохраните этот.",
      );
  }
}

/** Масштаб словами: без хвоста нулей и без научной записи. */
function scaleText(scale) {
  const value = Number(scale);
  if (!Number.isFinite(value) || value <= 0) return "1";
  const digits = value >= 10 ? 0 : value >= 1 ? 2 : value >= 0.1 ? 3 : 4;
  return String(Number(value.toFixed(digits)));
}

/**
 * Что Astral поправил: строки отчёта по числам состояния. Каждая — готовая строка на языке окна. Порядок: то, что
 * человек увидит сам (поворот, размер, рост), потом сетка и кости, потом то, чего Astral не использовал.
 */
export function ownReportLines(state) {
  if (!state) return [];
  const lines = [];
  if (state.orient?.turned)
    lines.push(
      tr("Повернули модель: её «вверх» и «вперёд» были направлены иначе."),
    );
  if (state.fit && Math.abs(Math.log(state.fit.scale)) > 0.03)
    lines.push(
      tr("Размер подогнан под штатного NPC: масштаб ×{0}.").replace(
        "{0}",
        scaleText(state.fit.scale),
      ),
    );
  if (state.height?.clamped)
    lines.push(
      tr("Рост ограничен: от {0} до {1} % роста штатного NPC.")
        .replace("{0}", String(Math.round(state.height.min * 100)))
        .replace("{1}", String(Math.round(state.height.max * 100))),
    );
  const high = (state.simplified || []).find((step) => step.level === "high");
  if (high)
    lines.push(
      tr("Упростили сетку: {0} → {1} треугольников.")
        .replace("{0}", number(high.from))
        .replace("{1}", number(high.to)),
    );
  if (state.skinning === "transferred")
    lines.push(tr("Скелет модели перенесён на скелет штатного NPC."));
  else if (state.skinning === "automatic")
    lines.push(
      state.skeleton === "not-humanoid"
        ? tr(
            "Скелет модели не похож на человеческий: привязку к костям NPC посчитали по форме.",
          )
        : tr("У модели нет скелета: привязку к костям NPC посчитали сами."),
    );
  if (
    state.skinning === "automatic" &&
    state.arms?.confident &&
    state.arms.l - state.arms.ped > 12
  )
    lines.push(tr("Руки опустили до позы штатного NPC."));
  for (const warning of state.warnings || []) {
    if (warning === "animations-ignored")
      lines.push(
        tr("Анимации из файла не используются: NPC двигается штатно."),
      );
    else if (warning === "morph-targets-ignored")
      lines.push(tr("Формы лица (блендшейпы) из файла не используются."));
    else if (warning === "texture-transform")
      lines.push(tr("Сдвиг и поворот картинок из файла не учитываются."));
    else if (warning === "single-sheet")
      lines.push(
        tr(
          "В игре у модели будет одна картинка цвета: остальные материалы файла в неё не вошли.",
        ),
      );
  }
  return lines;
}
