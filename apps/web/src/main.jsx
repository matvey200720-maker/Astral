import "./styles/index.css";
import DesktopApp from "./desktop-entry.jsx";
import {
  installRendererErrorCapture,
  installStaleBuildRecovery,
  watchLongFrames,
} from "./features/app-errors/index.js";
import { normalizeLanguage } from "./locales/desktop.js";
import { firstRunLanguage, systemTimeZone } from "./locales/time-zone-language.js";
import { prepareUiText } from "./locales/ui.js";
import { installHiddenRangeRelease } from "./utils/rangeSelection.js";
import { primeHibernation, startHibernationClient } from "./features/hibernation/hibernation-client.js";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

const query = () => new URLSearchParams(window.location.search);

// Раньше всего и без условий: отчёты о сбоях окна и кадрах дольше секунды, снятие невидимого
// диапазона выделения (ронял Chromium посреди кадра, бета 14.10) и перезагрузка за свежей сборкой.
installRendererErrorCapture();
watchLongFrames();
installHiddenRangeRelease();
installStaleBuildRecovery();

const LANGUAGE_KEY = "modovik-language";

// Сверка со словарём и зонд замера — только в разработке и в сборке замера (vite build --mode perf).
// Vite сворачивает условия, и в продуктовый бандл модули dev/* не попадают.
if (import.meta.env.DEV) {
  import("./closed-part/part-09.js").then((chunk) => chunk.installUiAudit());
}

/* Сыщик текстур и моделей сцены (`window.__astralTextureAudit`): пурпур,
   шахматка, чёрные и прозрачные карты, UV, нормали, свет — по живым сценам
   three. В продуктовой сборке MODE — "production": модуль не попадает в бандл. */
if (import.meta.env.DEV || import.meta.env.MODE === "perf") {
  void import("./closed-part/part-08.js").then(({ installTextureAudit }) =>
    installTextureAudit(),
  );
}

/* Редактор мастерской мимо полки (`window.__astralEditorDirect`): у GPS,
   интерьеров и уличных фонарей плитки нет, а смотреть их надо так же. */
if (import.meta.env.DEV || import.meta.env.MODE === "perf") {
  void import("./closed-part/part-02.js").then(({ installEditorDirect }) =>
    installEditorDirect(),
  );
}

if (import.meta.env.DEV || import.meta.env.MODE === "perf") {
  void import("./closed-part/part-03.js").then((chunk) => {
    // зонд оборачивает rAF, таймеры и наблюдателей: ?qa-noprobe даёт чистый замер
    if (query().has("qa-noprobe")) {
      return;
    }
    const env = import.meta.env;
    chunk.installPerfProbe({ mode: env.MODE, dev: env.DEV });
  });
}

// Режим запуска: скрытые окна-съёмщики узнаются по мосту их preload, интерфейса у них нет (Т-83);
// живая модель на настоящем GLB без остального окна — только в разработке; иначе обычный запуск.
const { astralClothingShooter: clothing, astralGunpackShooter: gunpack, astralPartShooter: part } = window;
const served = clothing
  ? import("./features/clothing/shooter-service.js").then((chunk) => chunk.serveClothingShots(clothing))
  : gunpack
    ? import("./components/desktop/workshop/gunpack/shooter-service.js").then((chunk) =>
        chunk.serveGunpackShots(gunpack),
      )
    : part
      ? import("./features/catalog/part-covers/shooter-service.js").then((chunk) => chunk.servePartShots(part))
      : import.meta.env.DEV && query().get("qa-live-model")
        ? import("./closed-part/part-06.js").then((chunk) =>
            chunk.mountQaLiveModel(document.getElementById("root"), query()),
          )
        : import.meta.env.DEV && query().get("qa-redux-layer-scene")
          ? import("./closed-part/part-07.js").then((chunk) =>
              chunk.mountQaReduxLayerScene(document.getElementById("root"), query()),
            )
          : null;

if (!served) {
  // Обычный запуск. Словарь (скорость 12.10) и память разделов после спячки (?hibernation=1) ждём до
  // первого кадра, но отказ любого шага окно не останавливает; ошибка самого запуска намеренно не
  // перехватывается. Условие фикстур свёрнуто Vite (Т-163).
  const fixtures =
    import.meta.env.MODE !== "perf" && !import.meta.env.DEV
      ? Promise.resolve()
      : import("./closed-part/part-05.js").then((chunk) => chunk.prepareQaFixtures());
  // Первый запуск: язык по общему правилу (`firstRunLanguage`: язык установщика `?lang=`, язык системы из `?syslang=` главного процесса (`navigator.languages` — без него: у Chromium язык Windows без перевода откатывается на en-US), пояс, английский), дальше его выбирают в настройках.
  // Хранилище может быть недоступно — тогда молча остаёмся на русском.
  let language = "ru";
  try {
    const stored = localStorage.getItem(LANGUAGE_KEY);
    const guess = stored ? null : firstRunLanguage({ installer: query().get("lang"), systems: query().get("syslang")?.split(",") ?? navigator.languages, zone: systemTimeZone() });
    if (guess) {
      localStorage.setItem(LANGUAGE_KEY, guess);
    }
  } catch {
    // хранилище недоступно
  }
  try {
    language = normalizeLanguage(localStorage.getItem(LANGUAGE_KEY));
  } catch {
    // хранилище недоступно
  }
  fixtures
    .finally(() => {
      return prepareUiText(language);
    })
    .finally(() => {
      return primeHibernation();
    })
    .catch(() => {})
    .then(() => {
      const container = document.getElementById("root");
      startHibernationClient();
      createRoot(container).render(
        <StrictMode>
          <DesktopApp />
        </StrictMode>,
      );
    });
}
