// Куда зимний слой цепляет украшения (22.11.2026). Чужие экраны о празднике не знают: после перестройки каталога, страницы мода
// или настроек правится только этот список. Один хозяин — одна запись; `kind` решает, что на нём вырастет.
//
//   cap      — снег на верхней кромке карточки или панели (лишь пока она на экране — IntersectionObserver, запас 400 px): один
//                пласт по её контуру вместе с дугами углов (`Snowbank.jsx`);
//                outline: потомок, чьё скругление и ширина задают контур; thickness: толщина шапки (7–11);
//                ice: сосульки (по умолчанию да); frost: иней — true (кромка, узор в одном углу у каждой третьей карточки), "strong"
//                (два угла, крупнее: кадры и галереи), "quiet" (два угла тише: окна) или "rim" (только кромка: панели с текстом);
//                frostIn: потомок, в котором лежит иней (кадр карточки-витрины с подписью под ним), иначе — весь хозяин;
//                panel: панель с текстом у верхней кромки — свисы на её лицо всего на несколько точек и без сосулек, а у панели с
//                `overflow: hidden` шапка живёт в родителе; stack: тесная стопка одинаковых карточек — снег только у верхней;
//   drift    — сугроб внутри блока у нижнего края (height: высота холмов), углы режет скругление самого блока;
//   screen   — экран, на котором по всему окну идёт падающий снег (один холст на окно, не на каждый блок);
//   pagesnow — панель поверх окна («Загрузки»): свой холст внутри неё, поверх содержимого;
//   backsnow — подложка окна поверх страницы (замок обновления): холст за самим окном, окно лежит выше;
//   orbit    — кольцо знака обновления: снег по дуге сверху;
//   hero     — баннер главной: праздничный слайд поверх кадра, ветка в углу, полоса календаря следом;
//   settings — «Внешний вид»: карточка выключателей;
//   wreath   — заголовок «Мастерская» на главной: венок рядом с ним;
//   frost    — только иней (поверхность без верхней кромки или с закрытой: окно с обрезкой, полоса);
//   drawer   — выезжающая панель (корзина, настройки профиля): зимний набор окна (`WindowKit.jsx`) и свой холст падающего снега
//                внутри неё (снег окна под панелью не прячется); `rail` — гирлянда рейки поднимается над затемнением;
//                `strand: false` — своей нити нет: над панелью стоит верхняя гирлянда окна (гирлянда не уходит под окна,
//                `winter.css`);
//   raise    — (у любой записи) пока такой хозяин на экране, рейка стоит над ним, и гирлянда рейки не режется его краем;
//   window   — окно поверх страницы: нить по верхней кромке (`strand: "window"` — продолжение гирлянды окна), сугроб `drift`
//                точек по нижней, иней `frost` только там, где нет подписей и органов;
//   editor   — тело редактора мастерской: сугробы под боковыми колонками и редкий снег в них (`EditorWinter.jsx`);
//   fir      — ёлка (className — положение), для пустых состояний;
//   garland  — нить огней поперёк блока (edge: top | bottom, inset);
//   rail     — боковая рейка: сугроб у подножия и вертикальная нить огней вдоль правого края.
export const TARGETS = [
  // ── главная ──
  {
    selector: ".astral-home .editorial-latest-card",
    kind: "cap",
    outline: ".astral-home-card-art",
    thickness: 9,
    frost: true,
  },
  // Пока подборка грузится, на месте карточек серые плиты: снег лежит и на них, чтобы ряд не был голым.
  { selector: ".astral-home .astral-home-skeletons > *", kind: "cap" },
  { selector: ".astral-home-hero", kind: "hero" },
  // Ячейка 31-го в окне календаря (шапка тоньше: ячейка ниже и уже).
  // Календарь владелец велел оставить как есть: ячейка 31-го — прежняя векторная шапка (bank: false).
  { selector: ".xmas-door.is-final", kind: "cap", thickness: 9, bank: false },
  // Хвоя у «Мастерской»: венок — у заголовка, веточки — в углах карточек.
  { selector: "#astral-home-continue-title", kind: "wreath" },
  // Карточки «Мастерской»: снег на кромке у каждой, как у подборки; хвоя — одна на раздел (венок у заголовка), не на каждой карточке.
  {
    selector: ".astral-home-continue-card",
    kind: "cap",
    thickness: 11,
    ice: false,
    frost: true,
  },
  // Полоса «Задание дня»: шапка сверху (сосульки у неё свои — три грозди по нижней кромке, лист оформления). Это карточка во всю
  // ширину, а не кнопка: шапка цельная по всей длине, на обоих углах снег сходит вниз по дуге (слово владельца 26.11).
  {
    selector: ".xmas-strip",
    kind: "cap",
    thickness: 12,
    ice: false,
    whole: true,
  },

  // ── каталог ──
  { selector: ".desktop-app .catalog-mod-card", kind: "cap", frost: true },
  {
    selector:
      ".desktop-app .public-catalog-grid .ui-media-card.is-store.is-poster",
    kind: "cap",
    frost: true,
  },
  { selector: ".selective-grid > .selective-tile", kind: "cap", frost: true },

  // ── страница мода ──
  { selector: ".desktop-app .mod-card .mod-stage-view", kind: "cap" },
  {
    selector: ".desktop-app .mod-wide .xw-frame",
    kind: "cap",
    thickness: 11,
    frost: "strong",
  },
  { selector: ".desktop-app .mod-wide .xw-about", kind: "drift", height: 8 },
  // Новая страница мода (ветка «карточки», влита в main 22.11): галерея, панель «Состав», лента «Подборка модов».
  {
    selector: ".desktop-app .mod-wide .xw-gallery",
    kind: "cap",
    thickness: 11,
    frost: "strong",
    sink: true,
  },
  {
    selector: ".desktop-app .mod-wide .xw-card.xw-components",
    kind: "cap",
    thickness: 9,
    frost: true,
  },
  {
    selector: ".desktop-app .mod-wide .xw-feed-card",
    kind: "cap",
    thickness: 7,
    ice: false,
  },

  // ── падающий снег на обычных страницах окна (в редакторах и студиях мастерской его нет) ──
  // В каталоге с малым числом модов пустой правый низ занимает сценка «сугроб и ёлки» (`corner`).
  { selector: ".public-catalog-page", kind: "screen", corner: true },
  { selector: ".mod-wide", kind: "screen" },
  { selector: '.desktop-content[data-page="overview"]', kind: "screen" },
  { selector: '.desktop-content[data-page="installed"]', kind: "screen" },
  { selector: '.desktop-content[data-page="profile"]', kind: "screen" },
  { selector: '.desktop-content[data-page="workshop"]', kind: "screen" },
  { selector: '.desktop-content[data-page="game-settings"]', kind: "screen" },
  { selector: '.desktop-content[data-page="reshade"]', kind: "screen" },
  { selector: '.desktop-content[data-page="profiles"]', kind: "screen" },
  // «Загрузки» — панель поверх окна (`.dl-page`, fixed): снег окна под ней не виден, поэтому у панели свой холст внутри неё.
  // панель «Загрузок» лежит выше рейки по слою и резала бы правую половину её гирлянды — рейка поднимается над ней
  { selector: ".dl-page", kind: "pagesnow", raise: true },

  // ── экраны обновления ──
  // Карточка обновления в углу (`.update-prompt`: качаем, готово, не вышло, предложение ветки) — совсем без снега (владелец
  // 26.11: шапка под гирляндой окна наезжала на неё и выглядела нелепо). Поэтому и у знака внутри карточки снежка нет (`skip`).
  { selector: ".update-orbit", kind: "orbit", skip: ".update-prompt" },
  // подложка замка — на всё окно под заголовком: холст снега за окном, нить окна по верху и сугроб по низу
  {
    selector: ".updates-lock-backdrop",
    kind: "backsnow",
    kit: { strand: "window", drift: 26 },
  },
  { selector: ".updates-lock", kind: "frost", frost: "quiet", avoid: true },
  { selector: ".updates-dialog", kind: "window", frost: "quiet", drift: 18 },
  { selector: ".updates-cover", kind: "cap", thickness: 11, frost: true },

  // ── «Загрузки»: карточка загрузки и две панели; у карточек свой overflow, поэтому снег ложится на них полосой внутри ──
  { selector: ".dl-hero", kind: "cap", thickness: 9, ice: false, frost: true },
  // карточки загрузок и настроек идут тесной стопкой: снег только у верхней (`stack`, как на сайте)
  {
    selector: ".dl-card",
    kind: "cap",
    thickness: 8,
    ice: false,
    frost: "rim",
    panel: true,
    stack: true,
  },

  // ── настройки, профиль, сборки: тонкие шапки на карточках ──
  // карточка значка стоит вплотную под подписью раздела: сугроб лёг бы на «Значок приложения», остаётся светлая кромка
  {
    selector: ".look-icon-settings > .settings-card",
    kind: "frost",
    frost: "rim",
  },
  {
    selector: ".settings-card, .settings-sum",
    kind: "cap",
    thickness: 8,
    ice: false,
    frost: "rim",
    panel: true,
    stack: true,
  },
  {
    selector: ".pf-card, .pf-strip",
    kind: "cap",
    thickness: 8,
    ice: false,
    frost: "rim",
    panel: true,
  },
  {
    selector: ".reshade-card",
    kind: "cap",
    thickness: 9,
    ice: false,
    frost: true,
    panel: true,
  },
  // «Сборки»: баннер сборки в игре, карточки и плитка «Создать сборку»
  // у баннера справа вверху плашка «Сейчас в игре»: шапка панели, свисающее сплющено
  {
    selector: ".builds-hero",
    kind: "cap",
    thickness: 8,
    ice: false,
    frost: "strong",
    panel: true,
  },
  // Подпись у них под кадром: иней — в самом кадре (`frostIn`), а не на всей карточке, иначе его кромка спускается линией мимо подписи.
  {
    selector: ".builds-card, .builds-new",
    kind: "cap",
    thickness: 9,
    ice: false,
    frost: true,
    frostIn: ".builds-cover, .builds-new-frame",
  },
  // «Графика»: шаблоны настроек
  {
    selector: ".graphics-template",
    kind: "cap",
    thickness: 8,
    ice: false,
    frost: "rim",
    panel: true,
  },

  // ── мастерская: карточки редакторов — как карточки каталога; в редакторе — только боковые колонки (гирлянды там нет, шапка и
  // сцена предпросмотра чистые) ──
  { selector: ".wsp-tile", kind: "cap", frost: true },
  { selector: ".ui-editor-shell > .ui-editor-body", kind: "editor" },

  // ── уведомления, пустые состояния ──
  {
    selector: ".desktop-action-toast",
    kind: "cap",
    thickness: 7,
    ice: false,
    panel: true,
  },
  // Плавающие карточки: «быстрая установка» и плашка подготовки.
  {
    selector: ".fast-install-offer",
    kind: "cap",
    thickness: 8,
    ice: false,
    frost: "rim",
    panel: true,
  },
  {
    selector: ".preparation-dock",
    kind: "cap",
    thickness: 8,
    ice: false,
    frost: "rim",
    panel: true,
  },
  // Пустое состояние: небольшая ёлка с огоньками рядом с рисунком.
  { selector: ".ui-empty.is-page", kind: "fir", className: "xw-fir-empty" },
  // Гирлянды местами: нить по верху разделителя «Похожие моды» на странице мода.
  {
    selector: ".desktop-app .mod-wide .xw-divider",
    kind: "garland",
    edge: "top",
  },

  // ── рейка ──
  // Сугроб у подножия боковой рейки, под значком настроек: невысокий. Шапок на значках нет (ведущая 22.11: значки читаются важнее).
  // Сугроб у подножия рейки и вертикальная нить огней вдоль её правого края.
  { selector: ".desktop-app .compact-sidebar", kind: "rail" },
  { selector: ".appearance-settings.settings-appearance", kind: "settings" },

  // ── выезжающие панели: нить окна продолжается по верхней кромке, внизу сугроб, снег идёт внутри ──
  {
    selector: ".cart-drawer.ui-dialog",
    kind: "drawer",
    frost: "quiet",
    drift: 24,
    strand: false,
    rail: true,
  },
  // корзина: невысокие шапки на нижних кнопках. Полоски снега по верхней кромке панели нет (27.11): кромка лежит прямо под
  // нитью окна, от снега там оставалась волосяная линия, которой нить касалась на изгибе, — на гирлянде снега нет.
  {
    selector: ".cart-drawer.ui-dialog > footer > button",
    kind: "cap",
    thickness: 6,
    ice: false,
  },
  {
    selector: ".pf-drawer.ui-dialog",
    kind: "drawer",
    frost: "quiet",
    drift: 22,
  },

  // ── окна: открытка дня и выбор цели установки — тот же набор (календарь владелец велел оставить как есть) ──
  { selector: ".ui-dialog.xmas-card", kind: "window", drift: 18 },
  {
    selector: ".clothing-install-dialog.ui-dialog",
    kind: "window",
    frost: "quiet",
    drift: 16,
  },

  // окно настроек стоит у рейки: гирлянда рейки поднимается над ним, как над корзиной
  {
    selector: ".settings-window.ui-dialog",
    kind: "frost",
    frost: "quiet",
    avoid: true,
    rail: true,
  },

  // ── все прочие окна: светлая кромка и тихий иней там, где нет подписей и органов ──
  {
    selector: ".ui-dialog:not(.xmas-advent, .xmas-card)",
    kind: "frost",
    frost: "quiet",
    avoid: true,
  },
];
