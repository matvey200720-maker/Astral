import { isTimecycleMod } from "../../../../../utils/catalogMedia.js";
import { motionEnabled } from "../../../../../motion-preference.js";
import ClipStage from "../ClipStage.jsx";
import SkyCyclePlayer from "../SkyCyclePlayer.jsx";
import YoutubeStage from "../YoutubeStage.jsx";
import WideDay from "./WideDay.jsx";

/*
 * Ролик, YouTube и сутки листом страницы-галереи: играют прямо в кадре галереи, на месте картинки (слово владельца 06.12.2026: «просто нажимать на картинку, и он должен быть
 * сразу в этой картинке без доп окна»). До 06.12 они открывались карточкой поверх страницы (`PreviewFrame`), её больше нет. Рамку кадра, выход и подпись ведёт `CardGallery`.
 */

/** Плеер по виду кадра: ролик (у таймцикла — с часами суток), YouTube, сутки листом, видео мода. */
export function PlayerBody({ view, entry, page }) {
  const { item } = entry;
  if (item.type === "clip")
    return (
      <>
        <ClipStage key={item.id} clip={item} />
        {page.motionOnly && isTimecycleMod(view.mod) && (
          <WideDay
            startHour={view.mod.domain?.timecycle?.cycle?.startHour ?? 12}
          />
        )}
      </>
    );
  if (item.type === "youtube")
    return <YoutubeStage key={item.id} id={item.id} />;
  if (item.type === "sky")
    return <SkyCyclePlayer key={item.src} cycle={item.cycle} autoPlay />;
  return (
    <figure className="xw-video" title={view.captionOf?.(item) || undefined}>
      {/* Нажали на кадр — ролик играет; петля (мини-карта с полосами) при «Движение: выкл» стоит стоп-кадром до ▶, как прежде (ТЗ 10.11.2026). */}
      {view.renderMedia(item, "xw-video-media", {
        playing: !item.loop || motionEnabled(),
        stage: true,
      })}
    </figure>
  );
}
