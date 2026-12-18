/*
 * Строка слоя «Своя модель» (14.12.2026): выбор `.glb`, контур рядом со штатным NPC, рост и отчёт «что Astral поправил».
 * Подгонку делает главный процесс; здесь — только то, что он прислал (`own-model.js`). Понятный отказ — текстом под кнопкой.
 */

import ActionRows from "../../../components/ui/ActionRows.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import { tr, useTr } from "../../../locales/ui.js";
import OwnModelSilhouette from "./OwnModelSilhouette.jsx";
import { ownFailureText, ownReportLines } from "./own-model-text.js";

export default function NpcOwnModel({ own, active = false }) {
  useTr();
  const { status, state, code, choose, cancel, setHeight } = own;
  const busy = status === "busy";
  const percent = state ? Math.round(state.height.after * 100) : 100;
  const lines = ownReportLines(state);
  return (
    <>
      <ActionRows
        label={tr("Своя модель")}
        actions={[
          busy
            ? {
                id: "own-cancel",
                label: tr("Отменить подгонку"),
                onClick: cancel,
              }
            : {
                id: "own-choose",
                label: state
                  ? tr("Выбрать другой файл .glb…")
                  : tr("Выбрать файл .glb…"),
                onClick: choose,
              },
        ]}
      />
      {busy ? (
        <p className="fx-hint" role="status">
          {tr("Подгоняем модель под штатного NPC…")}
        </p>
      ) : null}
      {code ? (
        <p className="fx-hint is-error" role="alert">
          {ownFailureText(code)}
        </p>
      ) : null}
      {active && !state && !busy && !code ? (
        <p className="fx-hint is-error" role="alert">
          {tr(
            "Файл модели забыт: выберите .glb заново, иначе она в игру не встанет.",
          )}
        </p>
      ) : null}
      {state ? (
        <>
          <OwnModelSilhouette
            stock={state.preview.stock}
            custom={state.preview.custom}
            pivot={state.preview.pivot}
            ratio={state.height.after}
          />
          <Slider
            editable
            label={tr("Рост")}
            hint={tr("100 % — как у штатного NPC")}
            value={percent}
            min={Math.round(state.height.min * 100)}
            max={Math.round(state.height.max * 100)}
            step={1}
            unit="%"
            disabled={busy}
            onChange={(value) => setHeight(value / 100)}
          />
          {lines.length ? (
            <div className="npc-own-report">
              <p className="npc-own-report-title">
                {tr("Что Astral поправил")}
              </p>
              <ul className="npc-own-report-list">
                {lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : null}
      <p className="fx-hint">
        {tr(
          "Модель подгоняется под рост, скелет и детализацию штатного NPC. Анимации и поведение NPC остаются штатными. Плащи, юбки и длинные волосы не двигаются сами: они едут вместе с телом.",
        )}
      </p>
      <p className="fx-hint">
        {tr("Файл остаётся только на вашем ПК и никуда не отправляется.")}
      </p>
      <p className="fx-hint">
        {tr(
          "Модель встанет в игру кнопкой «Применить» вместе с остальными правками. Цвет она возьмёт с одной картинки, вид NPC закрепится.",
        )}
      </p>
    </>
  );
}
