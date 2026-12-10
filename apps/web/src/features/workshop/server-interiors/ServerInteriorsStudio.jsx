/*
 * «Интерьеры серверов» (27.11.2026): корень раздела. Слот проекта в мастерской открывает полку интерьеров, плитка интерьера — редактор.
 * Раздел виден только в Alpha и dev (`enabled.js`); сюда мастерская не доходит, пока он выключен (`resolveEditor`).
 * Плитка карточки из нескольких записей (казино Majestic, `server-interiors-cards.js`) открывает один редактор: наборы всех записей качаются одним ходом (ворота),
 * в ленте помещений — помещения всех записей, выбор помещения другой записи меняет открытую запись (сцена загружается заново, редактор встаёт по ключу записи).
 */

import { Suspense, lazy, useCallback, useMemo } from "react";
import {
  remember,
  rememberedValue,
  useRememberedState,
} from "../../../section-memory.js";
import { serverInteriorsEnabled } from "./enabled.js";
import ServerInteriorPackGate from "./ServerInteriorPackGate.jsx";
import ServerInteriorsShelf from "./ServerInteriorsShelf.jsx";
import { cardOf } from "./server-interiors-cards.js";
import { interiorByKey } from "./server-interiors-shelf-data.js";

const ServerInteriorEditor = lazy(() => import("./ServerInteriorEditor.jsx"));

export default function ServerInteriorsStudio({
  onExit,
  project = "majestic",
  onNotice,
}) {
  const [openKey, setOpenKey] = useRememberedState(
    `serverinteriors:open:${project}`,
    "",
  );
  const opened = openKey ? interiorByKey(openKey) : null;
  const card = useMemo(() => cardOf(opened), [opened]);
  /* Какая запись карточки открыта: помнится, пока окно живо; нет выбора — та, что открыла плитка. */
  const [recordKey, setRecordKey] = useRememberedState(
    `serverinteriors:card:${card?.id || "none"}`,
    "",
  );
  const interior = card
    ? card.records.find((record) => record.key === recordKey) || opened
    : opened;
  const back = useCallback(() => setOpenKey(""), [setOpenKey]);
  /* Переход в другую запись карточки: сторона и помещение, которые там покажут, кладутся в память записи до того, как её редактор встанет. */
  const openRecord = useCallback(
    (record, { side = "inside", room = "" } = {}) => {
      remember(`serverinteriors:side:${record.key}`, side);
      if (room) {
        const key = `serverinteriors:rooms:${record.key}`;
        remember(key, {
          ...rememberedValue(key, {}),
          [record.interiorId]: room,
        });
      }
      setRecordKey(record.key);
    },
    [setRecordKey],
  );
  if (!serverInteriorsEnabled()) return null;
  if (!interior)
    return (
      <ServerInteriorsShelf
        project={project}
        onExit={onExit}
        onOpen={setOpenKey}
      />
    );
  return (
    <ServerInteriorPackGate
      interior={interior}
      interiors={card?.records}
      title={card?.main.title}
      onExit={back}
    >
      <Suspense fallback={null}>
        <ServerInteriorEditor
          key={interior.key}
          interior={interior}
          card={card}
          onRecord={openRecord}
          onExit={back}
          onNotice={onNotice}
        />
      </Suspense>
    </ServerInteriorPackGate>
  );
}
