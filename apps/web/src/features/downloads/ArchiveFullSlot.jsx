import { Suspense, lazy } from "react";
import { ROOM_DEAD_MIN, parseRoomMark } from "../../utils/installFailure.js";

/*
 * Место под отказом «архив игры заполнен», где встаёт выход (`ArchiveFullHelp.jsx`, 16.12.2026): у героя отказа и строки каталога (`ribbon/CatalogItems.jsx`)
 * и у отказа работы мастерской (`WorkshopInstallRow.jsx`). Сам выход грузится куском по запросу, и только если в метке отказа есть что предложить —
 * мёртвое место основы или тяжёлые моды: у старой метки и у чужого отказа в стартовый кусок «Загрузок» ничего не едет.
 *
 * `help` — что даёт «Загрузки» (`DownloadsPanel.jsx`): `installed`, `queue`, `nameOf`, `onRemove`, `onOpenGameSettings`.
 */
const ArchiveFullHelp = lazy(() => import("./ArchiveFullHelp.jsx"));

export default function ArchiveFullSlot({ detail, help = null }) {
  const mark = help ? parseRoomMark(detail) : null;
  if (!mark || (!(mark.dead >= ROOM_DEAD_MIN) && !mark.mods.length))
    return null;
  return (
    <Suspense fallback={null}>
      <ArchiveFullHelp detail={detail} {...help} />
    </Suspense>
  );
}
