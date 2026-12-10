/*
 * «Интерьеры серверов», свои новые объекты: правая колонка инструмента «Модели» (28.11.2026, int-models). Общая панель списка (`models/ModelsPanel.jsx`) приходит
 * готовой (`shared`); над ней — сколько объектов и почему предел, пометка «экспериментально» у Majestic, форма «Модель из игры» (3б) и причина, если сюда объект не
 * поставить (снаружи, нет сцены): общая панель тогда не показывается, а список остаётся в работе.
 */

import { useState } from "react";
import Button from "../../../../components/ui/Button.jsx";
import TextField from "../../../../components/ui/TextField.jsx";
import { tr, useTr } from "../../../../locales/ui.js";
import { trFill } from "../../../../locales/tr-fill.js";
import { GAME_COPY, MODELS_COPY } from "./models-copy.js";

/* Форма «Модель из игры»: имя штатной модели (`prop_beer_bottle`) → предпросмотр из игры → объект в списке. */
function GameObjectForm({ count, busy, onAdd }) {
  const [name, setName] = useState("");
  const submit = async (event) => {
    event.preventDefault();
    if (await onAdd?.(name)) setName("");
  };
  return (
    <form
      className="ui-panel fx-section recolor-section server-interior-game-form"
      aria-label={tr(GAME_COPY.title)}
      onSubmit={submit}
    >
      <TextField
        label={tr(GAME_COPY.field)}
        value={name}
        maxLength={64}
        placeholder={tr(GAME_COPY.placeholder)}
        onChange={setName}
      />
      <Button
        type="submit"
        size="sm"
        variant="secondary"
        disabled={busy || !name.trim()}
      >
        {tr(GAME_COPY.add)}
      </Button>
      <p className="fx-hint server-interior-game-hint">
        {tr(GAME_COPY.hint)}
        {count ? ` ${trFill(GAME_COPY.count, count)}` : ""}
      </p>
      {/* Отдельным абзацем: пояснение в панели редактора сжимается до трёх строк, и приписанная к прежнему фраза пропадала. */}
      <p className="fx-hint server-interior-game-look">
        {tr(GAME_COPY.lookFixed)}
      </p>
    </form>
  );
}

export default function ServerInteriorModelsPanel({
  shared,
  count = 0,
  limit = 16,
  experimental = false,
  blocked = "",
  gameCount = 0,
  gameBusy = false,
  onAddGame = null,
}) {
  useTr();
  return (
    <div className="server-interior-models" data-server-models-count={count}>
      <p className="fx-hint server-interior-models-limit">
        {trFill(MODELS_COPY.limit, count, limit)}
      </p>
      <p className="fx-hint server-interior-models-limit-why">
        {tr(MODELS_COPY.limitWhy)}
      </p>
      {experimental ? (
        <p className="fx-hint server-interior-models-experimental" role="note">
          {tr(MODELS_COPY.experimental)}
        </p>
      ) : null}
      {blocked ? (
        <p className="fx-hint place-models-warn" role="status">
          {blocked}
        </p>
      ) : (
        <>
          {onAddGame ? (
            <GameObjectForm
              count={gameCount}
              busy={gameBusy}
              onAdd={onAddGame}
            />
          ) : null}
          {shared}
        </>
      )}
    </div>
  );
}
