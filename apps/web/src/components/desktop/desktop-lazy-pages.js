import * as lazy from "./lazy-page.jsx";
import { modOpeningFallback } from "./catalog/mod-opening-fallback.jsx";

// Пути в import() нельзя прятать в таблицы: бандлер режет куски по литералам.
const feature = (name, loader) => lazy.featurePage(loader, name);

// «Каталог» и «Установленное» живут в одном куске, поэтому загрузчик общий.
function loadCatalogPages() {
  return import("../../features/catalog/pages.js");
}

export const OptimizationPage = feature("OptimizationPage", () =>
  import("../../features/optimization/index.js"),
);
export const ReshadePage = feature("ReshadePage", () => import("../../features/reshade/index.js"));
export const GameSettingsPage = feature("GameSettingsPage", () =>
  import("../../features/game-settings/index.js"),
);
export const BuildsPage = feature("BuildsPage", () => import("../../features/builds/index.js"));
export const ProfilePage = feature("ProfilePage", () =>
  import("../../features/profile/index.js"),
);
export const WeeklyPage = feature("WeeklyPage", () =>
  import("../../features/weekly/index.js"),
);

export const PublicationWorkbench = lazy.lazyPage(() => import("../../closed-part/part-01.js"));
/* Пока кусок страницы мода едет, на месте старого экрана каркас с названием, а не прозрачная строка (11.12.2026). */
export const ModDetailPage = lazy.lazyPage(() => import("./catalog/ModDetailPage.jsx"), { fallback: modOpeningFallback });

export const SearchPage = feature("AdvancedCatalogSearch", () =>
  import("./catalog/AdvancedCatalogSearch.jsx"),
);
export const CatalogPage = feature("CatalogPage", loadCatalogPages);
export const InstalledPage = feature("InstalledPage", loadCatalogPages);
export const WorkshopPage = feature("WorkshopPage", () =>
  import("../../features/workshop/index.js"),
);

// Подтяжка в простое идёт в этом порядке: частые страницы, редкие, затем тяжёлые.
// PublicationWorkbench (только администрация), InstalledPage (грузится с CatalogPage), ProfilePage и WeeklyPage (открывают редко, кусок небольшой) не нужны.
/* Страница мода — следом за каталогом (11.12.2026): щелчок по карточке обычно первый после него, а холодный кусок давал 0,3–0,5 с до первой смены. */
const FREQUENT = [WorkshopPage, CatalogPage, ModDetailPage, BuildsPage];
const OCCASIONAL = [SearchPage];
const HEAVY = [ReshadePage, GameSettingsPage, OptimizationPage];

export const OPENED_BY_CLICK = [...FREQUENT, ...OCCASIONAL, ...HEAVY];
