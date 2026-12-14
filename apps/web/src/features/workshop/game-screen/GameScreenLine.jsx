import { tr, useTr } from "../../../locales/ui.js";
import { trFill } from "../../../locales/tr-fill.js";
import ScreenPill from "./ScreenPill.jsx";
import { SCREEN_FORM_CHOICES, resolveScreenView } from "./game-screen-view.js";

/*
 * Экран игры рядом со сценой каждого редактора HUD (ТЗ H1, 14.11.2026): человек всегда видит, под какой экран
 * показан предпросмотр и откуда это известно. С 14.12.2026 это не карточка в два ряда, а одна плашка в строке над
 * превью (`ScreenPill`, владелец: «просто полоска с разрешением и стрелочка»):
 *
 *   [ 2560×1440 · 5:4 ⇄ ⌄ ]          экран известен
 *   [ ⚠ 16:9 ⌄ ]                     экран неизвестен или это Enhanced: показано для 16:9
 *   [ 2560×1440 · 5:4 → 4:3 ⌄ ]      предпросмотр показан под другую форму, чем в игре
 *
 * Фраза «Экран игры: 1920×1080, формат 4:3 (растянут), безопасная зона 3» — имя плашки для читалки и первая строка
 * выпадающего списка; в подсказке к ней — откуда известны формат и безопасная зона («из settings.xml», «Авто: по
 * разрешению», «нет файла — по умолчанию»; безопасная зона — настройка 212 профиля игрока). Список открывает выбор
 * формы из девяти: он меняет только предпросмотр (у мини-карты — форму окна, под которую человек двигает рамку).
 *
 * @param {object} props
 * @param {object} props.info `describeGameScreen(...)` — экран игры в одном виде.
 * @param {string|null} [props.chosen] Форма, выбранная вручную («4:3»), или `null` — как в игре.
 * @param {Function} [props.onChange] `(имяФормы | null) => void`; `null` — вернуться к экрану игры. Без него плашка
 *   только показывает экран.
 * @param {"game"|"monitor"|"none"|null} [props.zoomBasis] От чего посчитано «В размер игры» (`gameZoomBasis`); `null` — список молчит.
 * @param {boolean} [props.ofWork] Показана форма РАБОТЫ (мини-карта): расхождение с игрой называется прямо — «Работа показана
 *   под формой X, а в игре Y», — а не «Показано для X».
 */
export default function GameScreenLine({
  info,
  chosen = null,
  onChange = null,
  zoomBasis = null,
  ofWork = false,
  className = "",
}) {
  useTr();
  const view = resolveScreenView({ info, chosen });
  const known = Boolean(info?.known);

  const sourceOf = (group, key) => {
    if (group === "aspect")
      return (
        {
          settings: tr("из settings.xml"),
          project: tr("указано вами"),
          "auto-resolution": tr("Авто: по разрешению"),
          default: tr("нет файла — по умолчанию"),
          unknown: tr("не узнать"),
        }[key] || tr("не узнать")
      );
    return (
      {
        profile: tr("из профиля игрока (настройка 212)"),
        default: tr("по умолчанию"),
        unknown: tr("не узнать"),
      }[key] || tr("не узнать")
    );
  };

  let text;
  if (!known) {
    text = trFill(
      info?.reason === "enhanced"
        ? "Экран игры Enhanced не читается: показано для {0}"
        : "Экран игры неизвестен: показано для {0}",
      view.name,
    );
  } else {
    /* Прежний ответ главного процесса отдавал размер зоны (0,97), новый — шаг настройки (3): это одно и то же число. */
    const step =
      info.safeZoneStep ??
      (info.safeZone ? Math.round((1 - info.safeZone) * 100) : null);
    const base = info.resolution
      ? trFill("Экран игры: {0}, формат {1}", info.resolution, info.form)
      : trFill("Экран игры: формат {0}", info.form);
    const zone =
      step === null
        ? tr("безопасная зона по умолчанию")
        : trFill("безопасная зона {0}", step);
    text = `${info.stretched ? `${base} ${tr("(растянут)")}` : base}, ${zone}`;
  }
  const differs = known && view.source === "chosen" && !view.matchesGame;
  /* «Показано для…» — не тревога, но человек должен знать, что кадр не как в игре: и в плашке, и в списке. */
  const shownLine = differs
    ? ofWork
      ? trFill(
          "Работа показана под формой {0}, а в игре {1}",
          view.name,
          view.game?.name ?? info.form,
        )
      : trFill("Показано для {0}", view.name)
    : "";
  const summary = shownLine ? `${text} · ${shownLine}` : text;
  /* Источники называются и у неизвестного экрана: «нет файла — по умолчанию» или «не узнать» (Enhanced). */
  const sources = trFill(
    "Формат: {0}. Безопасная зона: {1}.",
    sourceOf("aspect", info?.sources?.aspect ?? "default"),
    sourceOf("inset", info?.sources?.inset ?? "unknown"),
  );
  const basis =
    zoomBasis === "game"
      ? trFill(
          "Увеличение в игре считано от разрешения игры {0}",
          info?.resolution || String(info?.width ?? ""),
        )
      : zoomBasis === "monitor"
        ? tr(
            "Увеличение в игре считано от монитора, разрешение игры неизвестно",
          )
        : "";

  /* Сводка — заголовок списка, а не пункт: всё, что раньше стояло строкой и абзацами, одним блоком над выбором. */
  const notes = [
    ["gs-line-text", text],
    ["gs-line-sources", sources],
    ["gs-line-shown", shownLine],
    ["gs-line-basis", basis],
  ].filter(([, line]) => line);
  const options = onChange
    ? [
        {
          heading: (
            <span className="gs-menu-notes">
              {notes.map(([name, line]) => (
                <span key={name} className={name}>
                  {line}
                </span>
              ))}
            </span>
          ),
        },
        ...(known ? [{ value: "game", label: tr("Как в игре") }] : []),
        ...SCREEN_FORM_CHOICES.map((form) => ({
          value: form.name,
          label: form.name,
        })),
      ]
    : [];
  const picked =
    view.source === "chosen" ? view.name : known ? "game" : view.name;

  return (
    <ScreenPill
      className={`gs-line${known ? "" : " is-warning"}${className ? ` ${className}` : ""}`}
      data={{
        "data-game-screen": true,
        "data-known": known ? "true" : "false",
        "data-form": view.name,
      }}
      resolution={known ? info.resolution || null : null}
      form={known ? info.form : view.name}
      shown={differs ? `→ ${view.name}` : null}
      stretched={known && Boolean(info.stretched)}
      warning={!known}
      summary={summary}
      title={`${summary}. ${sources}${basis ? ` ${basis}.` : ""}`}
      options={options}
      value={picked}
      onSelect={(value) => onChange?.(value === "game" ? null : value)}
    />
  );
}
