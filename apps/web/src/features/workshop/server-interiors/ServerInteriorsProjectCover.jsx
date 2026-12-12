/*
 * «Интерьеры серверов»: обложка плитки проекта в мастерской — коллаж из обложек готовых интерьеров проекта (решение ведущей 27.11.2026, правило обложки сборок
 * `BuildCoverCollage`): одна — во всю плитку, две — рядом, три — одна крупная и две стопкой; девять и больше — сетка 3×3. Картинки — только готовые обложки
 * (`server-interiors-ready.js`, `server-interiors-covers.js`); нет ни одной — обложки нет и плитка остаётся с значком. Под каждой картинкой плита скелета: полка мастерской ждёт и их.
 */

import { skeletonDelay } from "../../../components/ui/Skeleton.jsx";
import CoverPicture from "../covers/CoverPicture.jsx";
import { SERVER_INTERIOR_PROJECTS } from "@modovik/climb-contract/recolor/server-interiors/registry";
import { coverOf } from "./server-interiors-covers.js";
import { isReadyInterior } from "./server-interiors-ready.js";

/** Адреса обложек готовых интерьеров проекта по порядку реестра. */
export function projectCovers(project) {
  const entry = SERVER_INTERIOR_PROJECTS.find((item) => item.id === project);
  return (entry?.interiors || [])
    .filter(isReadyInterior)
    .map((interior) => coverOf(interior))
    .filter(Boolean);
}

/** Сколько обложек ложится в коллаж: 1, 2, 3 или 9. */
export const collageCount = (count) => (count >= 9 ? 9 : Math.min(count, 3));

/** Строка «Интерьеры серверов» в «Библиотеке»: одна запись на все проекты, а обложка — первый готовый интерьер каждого проекта. */
export function libraryCovers() {
  return SERVER_INTERIOR_PROJECTS.map(
    (entry) => projectCovers(entry.id)[0],
  ).filter(Boolean);
}

export function ServerInteriorsLibraryCover() {
  return <ServerInteriorsCollage covers={libraryCovers()} />;
}

export default function ServerInteriorsProjectCover({ project }) {
  return <ServerInteriorsCollage covers={projectCovers(project)} />;
}

function ServerInteriorsCollage({ covers }) {
  const shown = collageCount(covers.length);
  if (!shown) return null;
  return (
    <span
      className={`server-interiors-collage has-${shown}`}
      aria-hidden="true"
      data-covers={shown}
    >
      {covers.slice(0, shown).map((src, index) => (
        <span key={src} className="server-interiors-collage-cell">
          <CoverPicture
            src={src}
            kind="интерьеры серверов"
            slotId="server-interiors-majestic"
            delay={skeletonDelay(index)}
            loading="lazy"
          />
        </span>
      ))}
    </span>
  );
}
