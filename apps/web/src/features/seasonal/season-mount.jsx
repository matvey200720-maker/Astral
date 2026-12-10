import { lazy, Suspense } from "react";
import SeasonBoundary from "./SeasonBoundary.jsx";

// Всё, что новогоднее оформление держит в стартовом куске: идёт ли сезон и ленивый слой. Кнопка, гирлянда, снег, календарь,
// карточки, баннер главной, настройки, их тексты и стили лежат в `SeasonLayer.jsx`. Вне сезона слой не запрашивается и
// места под него нет. Вошёл ли человек и есть ли связь, слой выясняет сам (ответ главного процесса и события окна).
// Сезон: с 1 декабря по 14 января по Москве (UTC+3); `?xmas=<день>` включает его вне дат, `?xmas=off` выключает в сезон.
const mark = new URLSearchParams(location.search).get("xmas");
const moscow = new Date(Date.now() + 108e5);
const month = moscow.getUTCMonth();
const season = mark
  ? mark !== "off"
  : month > 10 || (!month && moscow.getUTCDate() < 15);
const Layer = lazy(() => import("./SeasonLayer.jsx"));

export default function SeasonMount(props) {
  return season ? (
    <SeasonBoundary>
      <Suspense fallback={null}>
        <Layer {...props} />
      </Suspense>
    </SeasonBoundary>
  ) : null;
}
