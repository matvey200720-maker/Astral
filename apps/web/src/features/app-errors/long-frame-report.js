// Отчёт о долгом кадре окна (LongFrame): заголовок и сведения, по которым ищут причину (03.12.2026).
// Лист без импортов: `report.js` подгружает его отдельным куском при первом долгом кадре, в стартовый кусок
// окна он не входит (главный кусок стоит у потолка сборки).

// Имя файла из адреса скрипта: хвост после / или \, без ?запроса и #якоря
const leafOf = (url) =>
  String(url ?? "")
    .split(/[\\/]/)
    .pop()
    .split(/[?#]/)[0] || "<page>";

// Хеш сборки в имени куска: дефис и 8 знаков перед .js или .mjs — то же правило, что у отчётов сайта
const BUILD_HASH = /-[\w-]{8}(?=\.m?js$)/;

const whole = (ms) => Math.round(Number(ms) || 0);

/*
 * Заголовок — секунды и кусок самого долгого скрипта без хеша сборки (`WorldMapCustomizer.js`, а не
 * `WorldMapCustomizer-BkI8LDLR.js`): иначе каждая сборка заводит тем же кадрам новые группы. В строках стека
 * хеш остаётся — по нему находят сборку.
 *
 * Стек: три строки сведений, затем до трёх самых долгих скриптов. Сведения — блокирующая часть кадра, время
 * от начала отрисовки и от начала стилей с вёрсткой до конца кадра, число скриптов, длительность и доля самого
 * долгого, его принудительная вёрстка, страница оболочки и редактор (класс открытой оболочки редактора; прочерк —
 * редактор не открыт). В строках сведений нет ни «at » в начале, ни «@»: договор не примет их за строки стека,
 * и числа не дробят отпечаток.
 *
 * Имя куска — место, где объявлена точка входа скрипта, а не место, где ушло время: `vendor` и `react` — это
 * планировщик React. Сколько занял сам скрипт, видно по его доле.
 */
export function longFrameReport(frame, page = "") {
  const rawMs = Number(frame?.duration);
  const seconds = Number.isFinite(rawMs) ? rawMs / 1000 : 0;
  const slowest = Array.from(frame?.scripts ?? []).sort(
    (left, right) => (right.duration || 0) - (left.duration || 0),
  );
  const top = slowest[0];
  const sinceMark = (mark) => whole(mark > 0 ? frame.startTime + rawMs - mark : 0);
  const editor = globalThis.document?.querySelector(".ui-editor-shell")?.className;

  const lead = top ? ` in ${leafOf(top.sourceURL).replace(BUILD_HASH, "")}` : "";
  const scripts = top
    ? `: slowest ${whole(top.duration)} ms (${whole((top.duration / rawMs) * 100)}%), forced layout ${whole(top.forcedStyleAndLayoutDuration)} ms`
    : "";
  const lines = [
    `frame ${whole(rawMs)} ms: blocking ${whole(frame?.blockingDuration)} ms, render ${sinceMark(frame?.renderStart)} ms, style and layout ${sinceMark(frame?.styleAndLayoutStart)} ms`,
    `scripts ${slowest.length}${scripts}`,
    `page ${page || "-"}, editor ${editor || "-"}`,
    ...slowest.slice(0, 3).map((script) => {
      const caller = script.sourceFunctionName || script.invoker || "<anonymous>";
      return `    at ${caller} (${leafOf(script.sourceURL)})`;
    }),
  ];

  return {
    name: "LongFrame",
    message: `Window frame took ${seconds.toFixed(1)} s${lead}`,
    stack: lines.join("\n"),
  };
}
