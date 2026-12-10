/*
 * Полка «Интерьеры серверов»: плитка проекта в мастерской открывает её, плитка интерьера — редактор.
 * Полка один в один как мастерская (слово владельца 27.11.2026): сверху заголовок и стрелка назад, ни поиска, ни заголовков разделов, а плитки — те же
 * квадраты с превью и подписью, что на полке редакторов (`poster/WorkshopPoster.jsx: Tile`, лист `poster.css`, та же сетка `wsp-grid`, плитка — прямой
 * ребёнок сетки). Картинка — тем же органом, что штатные обложки мастерской (`covers/EditorCover.jsx`): во весь кадр, под ней плита скелета, и сетка
 * встаёт целиком. Показаны только интерьеры, что реестр разрешает показывать (`display`), «целиком» или «не хватает» на плитке не пишется. Обложки нет —
 * плитка с глифом, как у редактора без обложки: рисованной замены нет.
 */

import { useEffect, useMemo } from "react";
import { parseServerInteriorsProject } from "@modovik/climb-contract/recolor/server-interiors/project";
import EditorShell from "../../../components/ui/EditorShell.jsx";
import {
  PhotoSkeleton,
  skeletonDelay,
} from "../../../components/ui/Skeleton.jsx";
import { tr, useTr, useUiLanguage } from "../../../locales/ui.js";
import { gapsCaption } from "./server-interiors-gaps-copy.js";
import { Tile } from "../poster/WorkshopPoster.jsx";
import { useInstallRecord } from "../useInstallRecord.js";
import { RECOLOR_INSTALL_KEYS } from "../install-queue/tasks/recolor.js";
import { schedulePortalSkyWarm } from "./server-interiors-backdrop.js";
import { scheduleServerInteriorsWarm } from "./server-interiors-warm.js";
import { cardMissing, cardOf } from "./server-interiors-cards.js";
import { coverOf } from "./server-interiors-covers.js";
import { PROJECT_TITLES, interiorsOf } from "./server-interiors-shelf-data.js";

const picture = (src, index) => (
  <span
    className="workshop-cover"
    data-cover="server-interiors"
    aria-hidden="true"
  >
    <PhotoSkeleton delay={skeletonDelay(index)} />
    <img
      className="workshop-cover-image workshop-cover-stock"
      data-photo=""
      src={src}
      alt=""
      loading="lazy"
      draggable="false"
      decoding="async"
    />
  </span>
);

/*
 * Какие интерьеры стоят в игре: у записи установки набора (той же, что у «Снять из игры» редактора) есть снимок поставленной работы, а пустых интерьеров
 * работа не хранит.
 */
function useInstalledInteriors() {
  const { record } = useInstallRecord(RECOLOR_INSTALL_KEYS.serverinteriors);
  return useMemo(
    () =>
      new Set(
        record?.installedState
          ? Object.keys(
              parseServerInteriorsProject(record.installedState).interiors,
            )
          : [],
      ),
    [record],
  );
}

export default function ServerInteriorsShelf({ project, onExit, onOpen }) {
  useTr();
  const language = useUiLanguage();
  const interiors = useMemo(() => interiorsOf(project), [project]);
  const installed = useInstalledInteriors();
  /* Небо за порталами помещения: программа собирается, пока человек выбирает интерьер. */
  useEffect(() => schedulePortalSkyWarm(), []);
  /* Новые версии наборов проекта, что уже на диске, — заранее, в полосе прогрева (`server-interiors-warm.js`). */
  useEffect(() => scheduleServerInteriorsWarm(project), [project]);
  const title = tr(PROJECT_TITLES[project] || "Интерьеры серверов");
  return (
    <EditorShell
      className="fx-editor server-interiors-shelf"
      bodyClassName="server-interiors-single"
      onBack={onExit}
      backLabel={tr("Назад в мастерскую")}
      title={title}
    >
      <div
        className="wsp server-interiors-wsp"
        data-workshop-shelf="server-interiors"
      >
        {interiors.length === 0 && (
          <p className="server-interiors-empty">
            {tr("Интерьеров этого проекта пока нет")}
          </p>
        )}
        <div className="wsp-grid" data-assembly-grid>
          {interiors.map((interior, index) => {
            const cover = coverOf(interior);
            /* Карточка из нескольких записей — одна плитка: «не показано» по сумме записей, «стоит в игре», если стоит любая из них. */
            const card = cardOf(interior);
            const gaps = gapsCaption(language, cardMissing(card, interior));
            const keys = card ? card.records.map((record) => record.key) : [interior.key];
            return (
              <Tile
                key={interior.key}
                tours={null}
                entry={{
                  /* Свой номер у каждой плитки: по нему стоят `data-slot` и подсказка (`aria-describedby`). */
                  slot: { id: `server-interiors-${project}-${interior.pack}` },
                  title: tr(interior.title),
                  /* «Не показано N вещей» ложится в описание плитки (подсказка), без новой строки поверх обложки. */
                  description: [tr(interior.place), gaps]
                    .filter(Boolean)
                    .join(". "),
                  cover: cover ? picture(cover, index) : null,
                  installed: keys.some((key) => installed.has(key)),
                  open: () => onOpen(interior.key),
                  warm: () => schedulePortalSkyWarm(),
                }}
              />
            );
          })}
        </div>
      </div>
    </EditorShell>
  );
}
