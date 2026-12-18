/*
 * Верх левой колонки Astral ReShade: что стоит и главное действие. Не
 * подключено — короткое объяснение и одна кнопка «Подключить»: она ставит
 * дополнение во все найденные места (одиночная игра и Majestic), ничего
 * выбирать не нужно. Подключено — «Отключить» и, если файлы старее поставки
 * или чего-то не хватает, «Обновить». Игра запущена — действия недоступны и
 * сказано почему (ReShade ложится в папку игры, а её открытой не трогаем).
 * Здесь же — клавиша панели: одно поле, умолчание Insert.
 */

import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import { CheckCircle, Warning } from "../../components/ui/icons.jsx";
import { tr, useTr } from "../../locales/ui.js";
import AstralWorksLine from "./AstralWorksLine.jsx";
import KeyCapture from "./KeyCapture.jsx";
import { keyNote } from "./astral-keys.js";

const PLACE_NAMES = Object.freeze({
  game: "Одиночная игра",
  majestic: "Majestic",
});

/* Что сказать о месте: `[слово, тревога?]`. */
function placeWords(place) {
  switch (place.kind) {
    case "on":
      return [tr("подключено"), false];
    case "stale":
      return [tr("подключено, файлы нужно обновить"), true];
    case "support":
      return [
        tr(
          "подключено — включите поддержку графических модификаций в лаунчере",
        ),
        true,
      ];
    case "ready":
      return [tr("можно подключить"), false];
    default:
      return [
        place.id === "majestic"
          ? tr("лаунчер не найден")
          : tr("игра не найдена"),
        false,
      ];
  }
}

export default function AstralStatus({ astral, keys }) {
  useTr();
  const {
    bridge,
    loaded,
    connected,
    stale,
    places,
    files,
    gameRunning,
    liveWorks,
    settings,
    settingsStatus,
    busy,
  } = astral;
  const missingFiles = Boolean(files) && files.available === false;
  const needsUpdate =
    connected && (stale || places.some((place) => place.kind === "stale"));
  const locked = Boolean(busy) || gameRunning;
  const panelNote = keyNote(
    "panel",
    settings.keys.panel,
    settings.keys,
    keys.rejected.panel,
  );

  if (!bridge)
    return (
      <EmptyState
        size="panel"
        title={tr("Astral ReShade подключается только в приложении")}
        text={tr(
          "В браузере доступны только кадры справа. Подключение и клавиши — в Astral Desktop.",
        )}
      />
    );

  return (
    <section
      className="astral-status"
      aria-label={tr("Состояние Astral ReShade")}
    >
      <header className="astral-status-head">
        <h1>{tr("Astral ReShade")}</h1>
        {loaded ? (
          <span
            className={`astral-state${connected ? " is-on" : ""}`}
            role="status"
          >
            {connected ? (
              <CheckCircle weight="fill" aria-hidden="true" />
            ) : null}
            {connected ? tr("Подключено") : tr("Не подключено")}
          </span>
        ) : null}
      </header>
      <p className="astral-hint">
        {tr(
          "Панель открывается в игре по клавише — слева выезжает узкая плашка с настройками. Здесь её подключают и назначают клавиши.",
        )}
      </p>
      {loaded ? (
        <ul className="astral-places" aria-label={tr("Где работает")}>
          {places.map((place) => {
            const [words, alarm] = placeWords(place);
            return (
              <li
                className={`astral-place is-${place.kind}`}
                key={place.id}
                data-place={place.id}
              >
                <span>{tr(PLACE_NAMES[place.id] ?? place.id)}</span>
                <small className={alarm ? "is-warning" : undefined}>
                  {words}
                </small>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="astral-hint">{tr("Смотрим, что стоит…")}</p>
      )}
      {connected ? <AstralWorksLine works={liveWorks} /> : null}
      <div className="astral-key-line">
        <span className="astral-key-label">{tr("Клавиша панели")}</span>
        <KeyCapture
          value={settings.keys.panel}
          label={tr("Клавиша панели")}
          disabled={settingsStatus === "broken" || settingsStatus === "newer"}
          onChange={(key) => keys.assign("panel", key)}
        />
      </div>
      {panelNote ? (
        <p
          className={`astral-note is-${panelNote.level}`}
          role={panelNote.level === "error" ? "alert" : undefined}
        >
          <Warning aria-hidden="true" /> {panelNote.text}
        </p>
      ) : null}
      {gameRunning ? (
        <p className="astral-note is-warning" role="status">
          <Warning aria-hidden="true" />{" "}
          {tr(
            "GTA V запущена — закройте игру, чтобы подключить или отключить Astral ReShade.",
          )}
        </p>
      ) : null}
      {missingFiles ? (
        <p className="astral-note is-warning">
          <Warning aria-hidden="true" />{" "}
          {tr(
            "Файлов Astral ReShade нет рядом с приложением — переустановите Astral.",
          )}
        </p>
      ) : null}
      {settingsStatus === "broken" ? (
        <p className="astral-note is-warning">
          <Warning aria-hidden="true" />{" "}
          {tr(
            "Файл настроек повреждён. Astral ReShade работает на умолчаниях, файл не тронут.",
          )}
        </p>
      ) : null}
      {settingsStatus === "newer" ? (
        <p className="astral-note is-warning">
          <Warning aria-hidden="true" />{" "}
          {tr(
            "Файл настроек записан более новой версией Astral. Он не тронут, пока приложение не обновится.",
          )}
        </p>
      ) : null}
      {settingsStatus === "busy" ? (
        <p className="astral-note is-warning" role="status">
          <Warning aria-hidden="true" /> {tr("Файл настроек занят, повторите.")}
        </p>
      ) : null}
      {loaded ? (
        <div className="astral-actions">
          {connected ? (
            <>
              {needsUpdate ? (
                <Button
                  variant="primary"
                  disabled={locked || missingFiles}
                  onClick={() => void astral.connect()}
                >
                  {busy === "connect" ? tr("Обновляем…") : tr("Обновить")}
                </Button>
              ) : null}
              <Button
                variant="secondary"
                disabled={locked}
                onClick={() => void astral.disconnect()}
              >
                {busy === "disconnect"
                  ? tr("Отключаем…")
                  : tr("Отключить Astral ReShade")}
              </Button>
            </>
          ) : (
            <Button
              variant="primary"
              disabled={locked || missingFiles}
              onClick={() => void astral.connect()}
            >
              {busy === "connect" ? tr("Подключаем…") : tr("Подключить")}
            </Button>
          )}
        </div>
      ) : null}
    </section>
  );
}
