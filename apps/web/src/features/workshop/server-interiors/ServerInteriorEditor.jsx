/*
 * Редактор одного интерьера сервера (27.11.2026): плитка полки открывает его. Собран из готовых органов, заново ничего не рисуется:
 *   — простой режим (первый экран, `ServerSimpleInspector.jsx`): один цвет на стены, пол, крышу или вещи разом; взятый инструмент помнится у интерьера;
 *   — кадр и сцена — `MajesticInteriorsStage` (главный процесс собирает помещение из файлов интерьера и GTA V игрока, `useProjectScene`);
 *   — «Предметы» — общая панель арены (`use-server-interior-items.jsx`): щелчок берёт одну вещь, части вещи; вещь можно спрятать;
 *   — «Листы» — любой лист корпуса или вещи (`use-server-interior-sheets.js`): цвет по светотени или своя картинка из студии текстур.
 * Работа — корень набора `serverinteriors` (`use-server-interior-work.js`, `recolor/server-interiors/project.js`, правки по ключу записи реестра):
 * спрятанные вещи `entities`, листы `sheets`, переключатель слоя «добавлено Astral» `additions` (по умолчанию выключен). «Установить» и «Снять» —
 * через `useRecolorEditor` и набор `serverinteriors` (`server-interiors-install.js`, главный процесс — `apps/desktop/src/server-interiors/install.js`).
 * Ключ вещи в работе: `<номер>` в первом помещении интерьера и `<помещение>:<номер>` в остальных (`server-interiors-keys.js`).
 * Набор, чьи помещения стыкуются порталами (залы казино), открывается весь одной сценой (`server-interiors-whole.js`): камера летает из зала в
 * зал через двери и проёмы, переключатель перелетает в помещение, панели показывают текущее; щелчок по вещи другого зала делает его текущим.
 * «Снаружи» — корпуса интерьера в своей точке мира наружной стороной, вокруг круг настоящего мира и чёрный купол.
 */

import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRememberedState } from "../../../section-memory.js";
import { Ghost, Images, Palette } from "../../../components/ui/icons.jsx";
import Button from "../../../components/ui/Button.jsx";
import EditorActions from "../../../components/ui/EditorActions.jsx";
import { StageBar } from "../../../components/ui/StageOverlay.jsx";
import EditorShell from "../../../components/ui/EditorShell.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import { withoutNote } from "../../../components/ui/editor-rail-groups.js";
import {
  useProjectCatalog,
  useProjectScene,
} from "../project-interiors-editor/project-interiors-data.js";
import { fill } from "../project-interiors-editor/project-interiors-text.js";
import MajesticInteriorsStage from "../majestic-interiors-editor/MajesticInteriorsStage.jsx";
import {
  defaultRoom,
  roomHex,
} from "../majestic-interiors-editor/majestic-interiors-entries.js";
import { cardRibbon } from "./server-interiors-cards.js";
import { roomLabelOf } from "./server-interiors-rooms.js";
import { statusLine } from "./server-interiors-status.js";
import { useServerHeaderFit } from "./use-server-header-fit.js";
import { INTERIORS_ITEMS_COPY } from "../majestic-interiors-editor/interiors-items.js";
import { INTERIORS_ITEMS_TOOL } from "../majestic-interiors-editor/use-interiors-items.jsx";
import { tr, useTr } from "../../../locales/ui.js";
import { loadPortalSky, portalBackdropOf } from "./server-interiors-backdrop.js";
import { floorAt, floorsOf, settleEye } from "./server-interiors-eye.js";
import { eyeOfFloor, eyeOfRoom } from "./server-interiors-eye-client.js";
import { useServerInstallReport } from "./ServerInstallReport.jsx";
import { useServerInstallPlan } from "./ServerInstallPlan.jsx";
import ServerRollbackDialog from "./ServerRollbackDialog.jsx";
import { unitOfInterior } from "./server-interiors-unit.js";
import ServerInteriorCrashBanner from "./ServerInteriorCrashBanner.jsx";
import {
  exteriorWorldKeyOf,
  isDiamondExterior,
  isGameExterior,
} from "./server-interiors-exterior.js";
import { useServerStreet } from "./use-server-street.js";
import { useServerInteriorWork } from "./use-server-interior-work.js";
import { stockSheetFiles } from "./server-interiors-stock-files.js";
import { useServerInteriorItems } from "./use-server-interior-items.jsx";
import { useServerInteriorSheets } from "./use-server-interior-sheets.js";
import { useServerSheetOverride } from "./use-server-sheet-override.jsx";
import { serverStageLoad } from "./server-interiors-load.js";
import {
  entryOfRoom,
  frameNumbers,
  placeInFrame,
  partsInWhole,
  roomAssetOf,
  wholeTableOf,
} from "./server-interiors-whole.js";
import { shellNumbers } from "./server-interiors-draft.js";
import { itemFocus } from "../items-panel/items-focus.js";
import { entityBounds } from "../items-panel/items-frame.js";
import { editableSheet } from "../majestic-interiors-editor/majestic-sheets-data.js";
import { sheetPlace } from "./server-interiors-sheet-place.js";
import ServerItemsInspector from "./ServerItemsInspector.jsx";
import ServerSheetsInspector from "./ServerSheetsInspector.jsx";
import ServerSimpleInspector from "./ServerSimpleInspector.jsx";
import ServerInteriorLayersV1 from "./ServerInteriorLayersV1.jsx";
import { workshopV1Enabled } from "../workshop-v1/enabled.js";
import { useServerSimpleMode } from "./use-server-simple-mode.js";
import { groupOfSurface } from "./server-interiors-simple.js";
import {
  SERVER_INTERIOR_MODELS_TOOL_ID,
  useServerInteriorModels,
} from "./models/use-server-interior-models.jsx";
import {
  currentPlanPolicy,
  serverPlanPolicy,
  subscribePlanPolicy,
} from "./server-interiors-install-plan.js";

const TOOLS = Object.freeze([
  {
    id: "simple",
    label: "Покраска",
    icon: <Palette />,
    group: "items",
    hint: "Один цвет на все стены, весь пол, крышу или вещи разом. Щелчок по кадру открывает нужную группу",
  },
  {
    id: "items",
    label: INTERIORS_ITEMS_TOOL.label,
    icon: INTERIORS_ITEMS_TOOL.icon,
    group: "items",
    hint: INTERIORS_ITEMS_TOOL.hint,
  },
  {
    id: "sheets",
    label: "Листы",
    icon: <Images />,
    group: "paint",
    hint: "Любой лист интерьера — стен, пола, потолка и вещей: перекрасить или положить свою картинку. Нажмите по стене, полу или потолку в кадре — выберется их лист; щелчок по вещи берёт вещь, её листы — в «Из чего»",
  },
]);
const translatedTools = () =>
  TOOLS.map((tool) => ({
    ...withoutNote(tool),
    label: tr(tool.label),
    hint: tr(tool.hint),
  }));

/* Значение пункта «Снаружи» в переключателе сцены; помещения — хеш MLO (`roomHex`). */
const OUTSIDE_VALUE = "outside";
const ignore = () => {};
const noModel = () => false;
const NO_MODELS = Object.freeze([]);
const NO_FLOORS = Object.freeze([]);

export default function ServerInteriorEditor({ interior, card = null, onRecord = null, onExit, onNotice }) {
  useTr();
  const project = interior.project;
  /* Новый вид мастерской (V1, только альфа): слева слои — покраска групп, свет, «Предметы», «Листы», «Модели» строками; справа кадр.
     Покраска и свет — всё помещение: кадр не подсвечивает; вещь или лист — одна из многих: тонкая обводка. */
  const v1 = workshopV1Enabled();
  /* Первый экран — простой режим; взятый инструмент помнится у интерьера, пока открыто окно. */
  const [savedTool, setTool] = useRememberedState(`serverinteriors:tool:${interior.key}`, "simple");
  const [simpleTab, setSimpleTab] = useRememberedState(`serverinteriors:simple:${interior.key}`, "walls");
  /* Выбор в «Откуда смотреть» живёт, пока открыто окно, у каждого интерьера свой — как вид арены (`arenas:view`). */
  const [rooms, setRooms] = useRememberedState(
    `serverinteriors:rooms:${interior.key}`,
    {},
  );
  /* Свет кадра: у светлых залов (пол Diamond) полный фон выжигал бы пол в белое; ручка — для проверки в песочнице (`__astralServerInteriorsEditor.setAmbient`). */
  const [ambient, setAmbient] = useState(0.6);
  const [daylight, setDaylight] = useState({ sun: 0.3, exposure: 0.85 });
  const [frame, setFrame] = useState({ unit: "", asset: null });
  /* «Модели» — только когда план разрешил свои объекты проекту: политика Majestic и аварийный выключатель приезжают его ответом, без ответа точки нет. */
  const policy = useSyncExternalStore(subscribePlanPolicy, currentPlanPolicy);
  const modelsAllowed = serverPlanPolicy(interior.project, policy).models;
  const tool =
    TOOLS.some((item) => item.id === savedTool) ||
    (savedTool === SERVER_INTERIOR_MODELS_TOOL_ID && modelsAllowed)
      ? savedTool
      : "simple";

  const catalog = useProjectCatalog(project);
  const { current: catalogCurrent, units: catalogUnits } = catalog;
  const unit = useMemo(
    () => (catalogCurrent ? unitOfInterior(catalogUnits, interior) : null),
    [catalogCurrent, catalogUnits, interior],
  );
  const unitId = unit?.id || "";
  /* Помещения-дубли записи реестра (`hiddenRooms`) не показываются: ни в переключателе, ни по умолчанию, ни из памяти. Вещам и ключам работы пак виден целиком. */
  const roomsShown = useMemo(
    () =>
      (unit?.mlo || []).filter(
        (item) => !interior.hiddenRooms?.includes(roomHex(item)),
      ),
    [unit, interior],
  );
  const shownRoom = roomsShown.some((item) => roomHex(item) === rooms[unitId])
    ? rooms[unitId]
    : roomsShown.length
      ? roomHex(defaultRoom({ mlo: roomsShown }))
      : "";
  /* «Снаружи» — штатное здание игры из установленной игры человека (`server-interiors-exterior.js`), у казино — Diamond Casino. Нет здания (коробка
     помещения без здания в мире, здание из пака сервера) — переключателя сторон нет: выключенной кнопки не показываем. */
  /* Карточка из нескольких записей (казино Majestic): «Снаружи» одно и принадлежит главной записи; во второй записи сцены снаружи нет, пункт ленты ведёт в главную. */
  const onMain = !card || card.main.key === interior.key;
  const worldPlace = onMain ? exteriorWorldKeyOf(interior) : "";
  const canOutside = Boolean(worldPlace);
  const ribbonOutside = Boolean(exteriorWorldKeyOf(card ? card.main : interior));
  const diamond = isDiamondExterior(interior);
  /* Здание по файлам не определено (`exterior.kind: "unknown"`): точка примерная — так и написано в подсказке и строке состояния (обзор 04.12). */
  const roughPlace = (card ? card.main : interior)?.exterior?.kind === "unknown";
  const [sideChoice, setSide] = useRememberedState(
    `serverinteriors:side:${interior.key}`,
    "inside",
  );
  const outside = sideChoice === "outside" && canOutside;
  /* Общая сцена всех помещений — у стыкующегося набора изнутри. «Модели» ставят объект в осях своего помещения: им оно открывается отдельно.
     Общая не собралась (слишком тяжела, нет игры) — по помещениям, как прежде. */
  const [wholeOff, setWholeOff] = useState("");
  const whole =
    Boolean(unit?.joined) &&
    !outside &&
    wholeOff !== unitId &&
    tool !== SERVER_INTERIOR_MODELS_TOOL_ID;
  const scene = useProjectScene(
    project,
    unitId,
    outside ? "" : whole ? "whole" : shownRoom,
    outside ? "" : interior.additions || "",
    outside ? "world" : "",
    "",
    outside ? worldPlace : "",
  );
  useEffect(() => {
    if (whole && scene.state === "missing" && unitId) setWholeOff(unitId);
  }, [whole, scene.state, unitId]);
  /* Улица за проёмами (прототип 02.12.2026, опыт `street`): настоящий мир вокруг здания вместо подложки ниже горизонта. */
  /* Улица за проёмами — и у общей сцены всех помещений: её место — место главного помещения (`scene.place`, главный процесс). */
  /* Улица по умолчанию выключена: встаёт после первого открытия «Снаружи» этого помещения в окне (сцена мира уже прочитана; `use-server-street.js`). */
  const [streetUnit, setStreetUnit] = useState("");
  useEffect(() => {
    if (outside && unitId) setStreetUnit(unitId);
  }, [outside, unitId]);
  const street = useServerStreet({
    project,
    unitId,
    interior,
    scene,
    outside,
    seen: Boolean(unitId) && streetUnit === unitId,
  });
  const table = whole ? wholeTableOf(scene) : null;
  /* В общей сцене текущим бывает любое помещение из неё — и то, что переключатель не называет, если щёлкнули по его вещи. */
  const room = entryOfRoom(table, rooms[unitId]) ? rooms[unitId] : shownRoom;
  const entry = table ? entryOfRoom(table, room) || table[0] : null;
  const firstHash = unit?.mlo?.[0]?.hash;
  const numbers = useMemo(
    () => frameNumbers({ unit, table, room }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [firstHash, table, room],
  );
  const label = tr(card ? card.main.title : interior.title);
  /* Вещи помещения с наборами сущностей: убирать можно любую из них (кроме оболочки), добавленные Astral идут следом. В общей сцене — своего помещения. */
  const itemCount = entry
    ? (entry.report?.base ?? entry.own)
    : (scene.report?.base ?? scene.report?.own ?? 0);

  /* Файлы игры листов штатных вещей кадра: правка листа пишет их себе (`server-interiors-stock-files.js`), ставится ниже, когда известен кадр. */
  const stockFilesRef = useRef(null);
  const { editor, work, editWork, editLayer, layerWork, shownWork } =
    useServerInteriorWork({ interior, card, onNotice, outside, stockFiles: stockFilesRef });
  /* Отчёт установки: что поставлено и что нет (`ServerInstallReport.jsx`) — пункт «⋯» и диалог. */
  const installReport = useServerInstallReport(editor);
  /* Что не установится — под кнопкой «Установить», в начале колонки (`ServerInstallPlan.jsx`): в шапке его слова резали название. */
  const installPlan = useServerInstallPlan(editor, {
    shown: Boolean(frame.asset),
  });
  const sceneAbsent =
    catalog.status === "web" ||
    (Boolean(catalogCurrent) && !unit) ||
    scene.state === "missing";

  /* Панели общей сцены видят текущее помещение — выборку из неё. */
  const panelAsset = useMemo(
    () =>
      frame.whole && entry && frame.asset
        ? roomAssetOf(frame.asset, entry)
        : frame.asset,
    [frame, entry],
  );
  const panelFrame = useMemo(
    () => (frame.whole ? { ...frame, asset: panelAsset, room } : frame),
    [frame, panelAsset, room],
  );
  const sheets = useServerInteriorSheets({
    project,
    unitId,
    outside,
    frame: panelFrame,
    allAsset: frame.whole ? frame.asset : null,
    label,
    editLayer,
    shownWork,
    onTool: setTool,
    shared: interior.exterior?.sharedSheets || null,
    serverProps: interior.exterior?.serverProps || null,
  });
  /* Перекраска штатных вещей включена — листы штатных вещей всей сцены кадра (общая сцена — весь интерьер) с их файлами игры. */
  const stockFiles = useMemo(
    () =>
      sheets.caps?.stockSheets && !outside && frame.unit === unitId
        ? stockSheetFiles(frame.asset)
        : null,
    [sheets.caps, outside, frame, unitId],
  );
  stockFilesRef.current = stockFiles;
  /* Сцена сервера читается долго: кадр ждёт её и листы (`server-interiors-load.js`). */
  const stageLoad = useMemo(serverStageLoad, []);
  /* Что кадр рисует на листе сверх обычного облика: убранный лист, отделка, картинка с подгонкой. */
  const sheetFrame = useServerSheetOverride({
    edits: sheets.frameEdits,
    materials: frame.unit === unitId ? frame.asset?.materials : null,
    textures: frame.unit === unitId ? frame.asset?.textures : null,
    frameSheets: sheets.allSheets,
    source: sheets.source,
    caps: sheets.caps,
  });
  /* Часть вещи из списка «Из чего» летит камерой к своему листу: сам перелёт ниже, где известны помещения. */
  const flyToSheetRef = useRef(null);
  const onSheetPlace = useCallback((name, only) => Boolean(flyToSheetRef.current?.(name, only)), []);
  const items = useServerInteriorItems({
    interior,
    tool,
    onTool: setTool,
    onNotice,
    absent: sceneAbsent,
    editLayer,
    layerWork,
    outside,
    unit,
    unitId,
    room,
    itemCount,
    added: (entry ? entry.report?.added : scene.report?.added) || undefined,
    addedShownOnly: Boolean(scene.report?.addedShownOnly),
    label,
    diamond,
    numbers,
    allAsset: frame.whole && frame.unit === unitId ? frame.asset : null,
    stockFiles,
    frameAsset: panelFrame.unit === unitId ? panelFrame.asset : null,
    frameRoom: panelFrame.unit === unitId ? panelFrame.room : "",
    frameSheets: sheets.itemSheets,
    lockedSheets: sheets.lockOf
      ? sheets.frameSheets.filter((one) => sheets.lockOf(one.name))
      : null,
    source: sheets.source,
    onSheetPlace,
    /* Своя картинка на общем листе — плашкой поверх вещи (ТЗ владельца 03.12.2026, п. Б): там, где ставятся свои объекты. */
    editWork,
    overModels: modelsAllowed,
    frameEntry: frame.whole ? entry : null,
    /* Новый вид (V1): выбранная вещь — своей копией, где она ставится; где нет — страница так и говорит. */
    oneFirst: v1,
  });
  const itemsKit = items.kit;
  /* «Свет» есть только внутри: снаружи у вкладки нет ламп наших моделей, и память о ней уступает «Стенам». */
  const simpleView = outside && simpleTab === "light" ? "walls" : simpleTab;
  const simple = useServerSimpleMode({
    active: tool === "simple",
    tab: simpleView,
    outside,
    exterior: interior.exterior,
    asset: panelFrame.unit === unitId ? panelFrame.asset : null,
    sheets: sheets.frameSheets,
    lockOf: sheets.lockOf,
    layerWork,
    source: sheets.source,
    stock: items.simple,
    editLayer,
    editWork,
    label,
  });
  const models = useServerInteriorModels({
    editor,
    interior,
    room,
    outside,
    roomLabelOf: (hash) => {
      const at = (unit?.mlo || []).findIndex((item) => roomHex(item) === hash);
      return at < 0 ? hash : roomLabelOf(interior, unit.mlo[at], at);
    },
    onRoom: (hash) => {
      setSide("inside");
      setRooms((current) => ({ ...current, [unitId]: hash }));
    },
    caps: {
      placeModels: modelsAllowed,
      placeModelsExperimental: items.caps.placeModelsExperimental,
    },
    tool,
    onTool: setTool,
    onNotice,
    absent: sceneAbsent,
  });

  const unitRef = useRef(unitId);
  unitRef.current = unitId;
  /* Помещение пришедшей сцены: только когда редактор не ждёт новую (прежнюю загрузчик отменяет сам). */
  const sceneRoomRef = useRef("");
  sceneRoomRef.current = scene.state === "ready" && !outside ? room : "";
  /* Чей кадр: помещение, вся общая сцена или «Снаружи». Пока в нём стоит прежняя сцена, а выбран уже другой сегмент, колонка ждёт, а щелчок по
     кадру ничего не берёт: правка, начатая в промежутке, легла бы не в тот слой. */
  const segment = outside ? OUTSIDE_VALUE : whole ? "whole" : room;
  /* Что стоит в переключателе: в общей сцене — текущее помещение. */
  const chosen = outside ? OUTSIDE_VALUE : room;
  const wholeRef = useRef(false);
  wholeRef.current = Boolean(table);
  const sceneSegmentRef = useRef("");
  sceneSegmentRef.current = scene.state === "ready" ? segment : "";
  const framePending =
    frame.unit === unitId &&
    Boolean(frame.asset) &&
    scene.state !== "missing" &&
    frame.segment !== segment;
  /* Открытая вещь или лист прежнего сегмента при смене закрываются. */
  const closeSelection = useRef(null);
  closeSelection.current = () => {
    itemsKit.stage.onClear?.();
    sheets.setSheet("");
    models.deselectElsewhere();
  };
  useEffect(() => {
    closeSelection.current();
  }, [segment]);
  /*
   * Кадр общей сцены живёт в номерах сеток сцены целиком, а части вещей «Предметы» считают по выборке помещения: кадру (щелчок по предмету
   * модели-набора, подсветка части) — части в номерах сцены (`partsInWhole`). Своя сцена помещения — как есть.
   */
  const stagePartsOf = itemsKit.stage.partsOf;
  const wholePartsOf = useMemo(
    () => (frame.whole && stagePartsOf ? (key) => partsInWhole(stagePartsOf(key)) : stagePartsOf),
    [frame.whole, stagePartsOf],
  );
  const stageItems = useMemo(
    () =>
      framePending
        ? {
            ...itemsKit.stage,
            partsOf: wholePartsOf,
            onSelect: ignore,
            onPick: ignore,
            onClear: ignore,
            onToggle: null,
            onShow: null,
            hoverSpec: null,
            fly: null,
          }
        : wholePartsOf === itemsKit.stage.partsOf
          ? itemsKit.stage
          : { ...itemsKit.stage, partsOf: wholePartsOf },
    [framePending, itemsKit.stage, wholePartsOf],
  );
  /* Свои объекты кадру — только свои этому сегменту и пока в кадре его сцена; ref кадра тот же всегда. */
  /* В общей сцене объекты текущего помещения только показываются — перенесённые на его место; двигают их в «Моделях». */
  const placedModels = models.stageProps.models;
  const wholeModels = useMemo(
    () => (entry ? placeInFrame(placedModels, entry) : NO_MODELS),
    [placedModels, entry],
  );
  const modelsStage =
    models.tool && !framePending && !table
      ? models.stageProps
      : {
          ...models.stageProps,
          models: table && !framePending ? wholeModels : NO_MODELS,
          modelSelection: null,
          modelHandlers: null,
          onAim: noModel,
        };
  /*
   * «Сквозь стены» (решение ведущей 04.12.2026, альфа 135): владелец хочет влететь в VIP казино из холла, а двери туда нет. По умолчанию
   * выключен — на каждое открытие окна заново; включён — полёт изнутри стены не держат, выключили — кадр выводит глаз из стены
   * (`orbit-stage.js`, `wall-escape.js`). Новой сцене (другое помещение, запись карточки) выключатель передаётся заново.
   */
  const [wallsThrough, setWallsThrough] = useState(false);
  const stageHandle = modelsStage.stageRef;
  useEffect(() => {
    stageHandle?.current?.setWallsThrough?.(wallsThrough);
  }, [stageHandle, wallsThrough, frame.asset]);
  const wallsBar = outside ? null : (
    <StageBar className="server-interiors-walls-bar" label={tr("Полёт")}>
      <Button
        size="sm"
        variant={wallsThrough ? "secondary" : "ghost"}
        icon={<Ghost />}
        aria-pressed={wallsThrough}
        data-server-walls-through={wallsThrough ? "on" : "off"}
        title={tr(
          "Полёт проходит сквозь стены, пол и потолок — так попадают в помещения без двери. Выключите — камера выйдет из стены в ближнее помещение",
        )}
        onClick={() => setWallsThrough((current) => !current)}
      >
        {tr("Сквозь стены")}
      </Button>
    </StageBar>
  );
  const { onAsset: onItemsAsset } = itemsKit;
  const onFrameAsset = useCallback(
    (loaded, eye) => {
      /* Общую сцену «Предметы» получают выборкой помещения (ниже), а не целиком. */
      if (!wholeRef.current) onItemsAsset?.(loaded, eye);
      setFrame({
        unit: unitRef.current,
        room: sceneRoomRef.current,
        segment: sceneSegmentRef.current,
        asset: loaded,
        whole: wholeRef.current,
      });
    },
    [onItemsAsset],
  );
  const panelRoom = useRef("");
  useEffect(() => {
    if (!frame.whole || !panelAsset || !entry) return;
    panelRoom.current = room;
    /* Списки зала длинные: пересчёт — переходом, кадр перелёта его не ждёт. */
    startTransition(() => onItemsAsset?.(panelAsset, entry.eye?.eye || null));
  }, [panelAsset, frame.whole, entry, room, onItemsAsset]);

  /* Перелёт в помещение общей сцены: на проверенный глаз его пола (`settleEye` по выборке, считает поток). Последний просивший побеждает. */
  const [flight, setFlight] = useState({ seq: 0, target: null });
  const flightAsked = useRef(0);
  const flyToRoom = (value) => {
    const target = entryOfRoom(table, value);
    if (!target || !frame.asset) return;
    const mine = roomAssetOf(frame.asset, target);
    const asked = (flightAsked.current += 1);
    eyeOfRoom(mine, target.eye, mine.bounds).then((eye) => {
      if (asked !== flightAsked.current) return;
      startTransition(() => setFlight((current) => ({ seq: current.seq + 1, target: eye || target.eye })));
    });
  };

  /* Этажи текущего помещения — телепорт сверху в один щелчок (ТЗ владельца 03.12.2026, п. Д): «Этаж 1», «Этаж 2»… снизу вверх (`floorsOf`, комнаты по
     вещам); один этаж — кнопок нет. Выбран этаж, где камера встала (`onEye` кадра: и после полёта мышью, не только после телепорта — обзор 04.12);
     свежий перелёт главнее, пока камера после него не встала; до перелётов и остановок — глаз сцены. */
  const floors = useMemo(
    () => (outside || framePending || !panelAsset ? NO_FLOORS : floorsOf(panelAsset)),
    [outside, framePending, panelAsset],
  );
  const flightBase = useRef({ segment: "", seq: 0 });
  if (flightBase.current.segment !== segment) flightBase.current = { segment, seq: flight.seq };
  const lookingFrom =
    (flight.seq > flightBase.current.seq ? flight.target?.eye : null) || (entry?.eye || scene.eye)?.eye || null;
  const [restFloor, setRestFloor] = useState(null);
  const floorsNow = useRef(null);
  floorsNow.current = { floors, seq: flight.seq };
  const onEye = useCallback((eye) => {
    const { floors: list, seq } = floorsNow.current;
    const index = floorAt(list, eye);
    setRestFloor((was) => (was && was.floors === list && was.seq === seq && was.index === index ? was : { floors: list, seq, index }));
  }, []);
  const restShown =
    restFloor && restFloor.floors === floors && restFloor.seq === flight.seq && restFloor.index >= 0 ? restFloor.index : -1;
  const floorShown = restShown >= 0 ? restShown : floorAt(floors, lookingFrom);
  const flyToFloor = (index) => {
    const asset = panelAsset;
    if (!asset) return;
    const asked = (flightAsked.current += 1);
    eyeOfFloor(asset, index).then((eye) => {
      if (asked !== flightAsked.current || !eye) return;
      startTransition(() => setFlight((current) => ({ seq: current.seq + 1, target: eye })));
    });
  };

  /* Глаза залов считаются заранее, по одному: выбор зала получает готовый ответ и летит сразу. */
  useEffect(() => {
    if (!frame.whole || !frame.asset || !table) return undefined;
    let alive = true;
    let timer = 0;
    const queue = [...table];
    const next = () => {
      const target = queue.shift();
      if (!alive || !target) return;
      const mine = roomAssetOf(frame.asset, target);
      eyeOfRoom(mine, target.eye, mine.bounds).finally(() => {
        if (alive) timer = setTimeout(next, 150);
      });
    };
    timer = setTimeout(next, 800);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [frame.whole, frame.asset, table]);

  /* Общая сцена открылась на запомненном зале (вернулись в редактор, ушли из «Моделей») — камера летит в него, а не остаётся в главном. */
  useEffect(() => {
    if (frame.whole && frame.asset && table && room !== table[0].room)
      flyToRoom(room);
    // Перелёт — один раз на пришедшую сцену: дальше залы меняют переключатель и щелчки.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame.asset]);

  /* «Подлететь к вещи номер такой-то и встать лицом к ней» — щелчку по строке списка в панелях (владелец, 01.12.2026). Вещь другого зала
     общей сцены делает его текущим. */
  const flyToThing = useCallback(
    (number) => {
      const asset = frame.asset;
      if (!asset || !Number.isInteger(number)) return false;
      const home = (entry?.eye || scene.eye)?.eye || null;
      const target = itemFocus(home, entityBounds(asset).get(number), { asset, key: number });
      if (!target) return false;
      if (frame.whole && numbers.roomOf(number) !== room) setRooms((current) => ({ ...current, [unitId]: numbers.roomOf(number) }));
      /* Перелёт к вещи отменяет перелёт в зал, что ещё считается. */
      flightAsked.current += 1;
      setFlight((current) => ({ seq: current.seq + 1, target }));
      return true;
    },
    [frame, entry, scene.eye, numbers, room, unitId, setRooms],
  );

  /* К листу: ближайший крупный кусок в своём помещении (в общей сцене — в текущем, а нет там — в любом, и тот становится текущим). `only` — куски только
     этой вещи (строка «Из чего»). */
  const flyToSheet = useCallback(
    (name, only = null) => {
      const asset = frame.asset;
      if (!asset) return false;
      const home = (entry?.eye || scene.eye)?.eye || null;
      const mine = (mesh) =>
        only !== null ? mesh.entity === only : !frame.whole || !Number.isInteger(mesh.entity) || numbers.roomOf(mesh.entity) === room;
      let place = sheetPlace(asset, name, { home, accept: mine });
      if (!place && frame.whole && only === null) place = sheetPlace(asset, name, { home });
      if (!place) return false;
      if (frame.whole && Number.isInteger(place.entity) && numbers.roomOf(place.entity) !== room)
        setRooms((current) => ({ ...current, [unitId]: numbers.roomOf(place.entity) }));
      /* Как и к вещи: ещё считающийся перелёт в зал отменяется. */
      flightAsked.current += 1;
      setFlight((current) => ({ seq: current.seq + 1, target: place.pose }));
      return true;
    },
    [frame, entry, scene.eye, numbers, room, unitId, setRooms],
  );
  flyToSheetRef.current = flyToSheet;

  /* Щелчок по вещи или листу другого зала: он становится текущим, а щелчок отдаётся панелям, когда они его показали. */
  const pendingHit = useRef(null);
  const replayRef = useRef(null);
  const roomGate = useCallback(
    (hit) => {
      if (!frame.whole || !Number.isInteger(hit?.entity)) return false;
      const target = numbers.roomOf(hit.entity);
      if (target === room) return false;
      pendingHit.current = { room: target, hit };
      setRooms((current) => ({ ...current, [unitId]: target }));
      return true;
    },
    [frame.whole, numbers, room, unitId, setRooms],
  );
  const foreignHit = useMemo(
    () =>
      frame.whole
        ? (hit) => Number.isInteger(hit?.entity) && numbers.roomOf(hit.entity) !== room
        : null,
    [frame.whole, numbers, room],
  );
  replayRef.current = (hit) => {
    /* Простой режим: щелчок открывает группу того, по чему щёлкнули. В новом виде (V1) вещь — не группа: щелчок по ней открывает «Предметы» на
       ней самой (слово владельца 11.12: «я выбираю конкретный предмет… а у меня всё равно меняются все аппараты»). */
    if (tool === "simple") {
      const shell = shellNumbers(panelAsset).has(hit.entity);
      if (shell || !v1) {
        setSimpleTab(shell ? groupOfSurface(hit.info?.surface) : "objects");
        return;
      }
    }
    /* «Листы»: стены, пол и потолок берутся листом (и плашки на них — наклейки своих файлов), всё прочее — вещью, как щелчок в своём зале. */
    const sheet = tool === "sheets" ? editableSheet(hit.info, { decals: true }) : "";
    if (sheet && shellNumbers(panelAsset).has(hit.entity))
      sheets.onSheetPick(sheet, hit);
    else items.onThing(hit.entity, hit);
  };
  useEffect(() => {
    const next = pendingHit.current;
    if (!next || next.room !== panelRoom.current) return;
    pendingHit.current = null;
    replayRef.current(next.hit);
  }, [itemsKit.stage.objects]);

  /* Песочница (только dev): выбор инструмента и работа — проверкам кадра. */
  /* Свет, рамка и стартовый вид общей сцены — по главному помещению, как у него одного. */
  const focusAsset = useMemo(
    () => (table ? (loaded) => roomAssetOf(loaded, table[0]) : null),
    [table],
  );
  const { frameSheets, setSheet } = sheets;
  useEffect(() => {
    if (!import.meta.env?.DEV) return undefined;
    const hook = {
      project: editor.project,
      replace: editor.replace,
      setTool,
      setSheet,
      flyToThing,
      setAmbient,
      setDaylight,
      sheets: frameSheets,
      unit,
      /* Части кадра и щелчок по вещи номером — проверкам кадра открыть ровно нужную вещь. */
      parts: frame.asset?.parts || [],
      pickThing: items.onThing,
      /* Свои объекты помещения в кадре (и плашки своих картинок поверх вещей) — проверкам кадра. */
      models: placedModels,
    };
    window.__astralServerInteriorsEditor = hook;
    return () => {
      if (window.__astralServerInteriorsEditor === hook)
        delete window.__astralServerInteriorsEditor;
    };
  }, [editor.project, editor.replace, frameSheets, setSheet, setTool, unit, flyToThing, frame.asset, items.onThing, placedModels]);

  /*
   * Один переключатель «Откуда смотреть», как у арены (решение владельца 27.11.2026): «Снаружи» (если здание есть) и каждое помещение пака по имени из
   * реестра (`interior.roomNames[<хеш помещения>]`, данные, не окна; нет имени — запасная подпись «Помещение N»). Голых чисел нет. Один пункт — переключателя нет,
   * имя помещения идёт в строку состояния.
   */
  /* Лента карточки: помещения обеих записей по порядку реестра, у первого помещения второй записи — тонкий разделитель (`is-group-start`). */
  const ribbon = useMemo(() => cardRibbon(card), [card]);
  const sceneOptions = [
    ...(ribbonOutside
      ? [
          {
            value: OUTSIDE_VALUE,
            id: "server-interiors-side-outside",
            label: tr("Снаружи"),
            title: diamond
              ? tr(
                  "Штатное здание Diamond Casino из вашей игры, вокруг — круг настоящего мира",
                )
              : isGameExterior(card ? card.main : interior)
                ? tr(
                    "Здание из вашей игры, где стоит интерьер, вокруг — круг настоящего мира",
                  )
                : roughPlace
                  ? tr(
                      "Примерное место интерьера: здание по файлам сервера не определено. Вокруг — улица из вашей игры с файлами сервера. Только посмотреть — здание снаружи здесь не правится",
                    )
                  : tr(
                    "Где стоит интерьер: здание и улица вокруг из вашей игры с файлами сервера. Только посмотреть — здание снаружи здесь не правится",
                  ),
          },
        ]
      : []),
    /* Самое большое помещение — первым после «Снаружи»: оно же открывается по умолчанию (`defaultRoom`). Запасной номер «Помещение N» — по порядку в паке. */
    ...(card
      ? ribbon.map(({ hash, record, name, start }) => {
          const unitOfRecord = record.key === interior.key ? unit : unitOfInterior(catalogUnits, record);
          const stat = unitOfRecord?.mlo?.find((item) => roomHex(item) === hash);
          return {
            value: hash,
            id: `server-interiors-room-${hash}`,
            label: tr(name),
            title: stat ? `${tr(name)} · ${fill(tr("комнат: {0}, вещей: {1}"), stat.rooms, stat.entities)}` : tr(name),
            ...(start ? { className: "is-group-start" } : {}),
          };
        })
      : roomsShown
      .map((item, index) => ({ item, index }))
      .sort((a, b) => (b.item.entities || 0) - (a.item.entities || 0))
      .map(({ item, index }) => ({
        value: roomHex(item),
        id: `server-interiors-room-${roomHex(item)}`,
        label: roomLabelOf(interior, item, index),
        title: `${roomLabelOf(interior, item, index)} · ${fill(tr("комнат: {0}, вещей: {1}"), item.rooms, item.entities)}`,
      }))),
  ];
  const sceneSwitch =
    sceneOptions.length > 1
      ? {
          label: tr("Откуда смотреть"),
          options: sceneOptions,
          value: chosen,
          onChange: (value) => {
            if (value === OUTSIDE_VALUE) {
              /* Из второй записи карточки «Снаружи» — у главной: сцена меняется, как при переходе между записями. */
              if (!onMain) onRecord?.(card.main, { side: "outside" });
              else setSide("outside");
              return;
            }
            const target = ribbon.find((item) => item.hash === value)?.record;
            if (card && target && target.key !== interior.key) {
              onRecord?.(target, { side: "inside", room: value });
              return;
            }
            if (table) flyToRoom(value);
            /* Переходом: щелчок не ждёт коммита, кадр перелёта идёт между кусками пересчёта. */
            startTransition(() => {
              setSide("inside");
              setRooms((current) => ({ ...current, [unitId]: value }));
              if (table) sheets.setSheet("");
            });
          },
        }
      : null;
  useServerHeaderFit({
    segment: chosen,
    count: sceneOptions.length,
    label,
  });
  /* Единственная опция: имя помещения — в строке состояния рядом с местом. */
  const soleRoom =
    sceneOptions.length === 1 && !canOutside ? sceneOptions[0].label : "";

  /* Колонки «Предметы» и «Листы» — одни и те же в прежнем виде и внутри строк нового (V1). */
  const itemsInspector = (
    <ServerItemsInspector
      onFlyToThing={flyToThing}
      hideDeadSwitches={v1}
      interior={interior}
      outside={outside}
      diamond={diamond}
      caps={items.caps}
      report={
        entry?.report
          ? { ...scene.report, ...entry.report }
          : scene.report
      }
      work={work}
      editWork={editWork}
      label={label}
      panel={itemsKit.panel}
    />
  );
  const sheetsInspector = (
    <ServerSheetsInspector
      onFlyToSheet={flyToSheet}
      sheets={sheets}
      outside={outside}
      loading={scene.state === "loading"}
      project={project}
      unitId={unitId}
      label={label}
      onNotice={onNotice}
      absent={sceneAbsent}
    />
  );

  return (
    <EditorShell
      toolCards={false}
      className="fx-editor recolor-editor majestic-interiors-editor server-interiors-editor"
      onBack={onExit}
      backLabel={tr("Назад к интерьерам")}
      title={label}
      status={statusLine(label, [tr(interior.place), soleRoom, outside && roughPlace ? tr("Место примерное") : ""])}
      scene={sceneSwitch}
      tabs={
        floors.length > 1 ? (
          <SegmentedControl
            options={floors.map((_, index) => ({
              value: String(index),
              id: `server-interiors-floor-${index}`,
              label: fill(tr("Этаж {0}"), index + 1),
              title: fill(tr("Перелететь на этаж {0}"), index + 1),
            }))}
            value={String(floorShown)}
            onChange={(value) => flyToFloor(Number(value))}
            label={tr("Этажи")}
            indicator
            size="sm"
            className="server-interiors-floors"
          />
        ) : null
      }
      tools={v1 ? null : [...translatedTools(), ...(models.tool ? [models.tool] : [])]}
      tool={v1 ? undefined : tool}
      onTool={v1 ? undefined : setTool}
      selection={v1 ? (tool === "simple" ? "none" : "outline") : undefined}
      guide={
        tool === SERVER_INTERIOR_MODELS_TOOL_ID
          ? models.guide
          : editor.guide(false, {
              aim:
                tool === "items"
                  ? tr(INTERIORS_ITEMS_COPY.aim)
                  : tool === "simple"
                    ? tr("выбрать группу под курсором")
                    : tr("взять лист под курсором"),
            })
      }
      guideKey="serverinteriors"
      guideFlash={editor.cameraMode}
      actions={
        <EditorActions
          {...editor.actionProps({
            compare: true,
            more: installReport.more,
            onMore: installReport.onMore,
          })}
          apply={editor.apply}
        >
          {editor.gameButtons}
        </EditorActions>
      }
      inspector={
        <>
          {/* Игра вылетела по файлу нашего интерьера: карточка над панелью («Снять из игры» — тот же откат, что пункт меню); без записи падения её нет. */}
          <ServerInteriorCrashBanner
            editor={editor}
            busy={Boolean(editor.installRecord?.rollingBack)}
          />
          {installPlan.button}
          {framePending ? (
            /* Смена стороны («Снаружи» ↔ помещение) — на кадре карточка загрузки (`MajesticInteriorsStage`), не «следующее помещение». */
            <p className="fx-hint" role="status" data-server-frame-waiting="">
              {(frame.segment === OUTSIDE_VALUE) !== outside ? tr("Собираем…") : tr("Собираем следующее помещение…")}
            </p>
          ) : v1 ? (
            <ServerInteriorLayersV1
              tool={tool}
              onTool={setTool}
              tab={simpleView}
              onTab={setSimpleTab}
              simple={simple}
              loading={scene.state === "loading" && !frame.asset}
              outside={outside}
              label={label}
              layerWork={layerWork}
              editLayer={editLayer}
              editWork={editWork}
              sheets={sheets}
              asset={panelFrame.unit === unitId ? panelFrame.asset : null}
              exterior={interior.exterior}
              stock={items.simple}
              itemsPanel={itemsInspector}
              sheetsPanel={sheetsInspector}
              models={models.tool ? models : null}
            />
          ) : tool === SERVER_INTERIOR_MODELS_TOOL_ID ? (
            models.panel
          ) : tool === "simple" ? (
            <ServerSimpleInspector
              simple={simple}
              tab={simpleView}
              onTab={setSimpleTab}
              onDetails={() => setTool("items")}
              loading={scene.state === "loading" && !frame.asset}
            />
          ) : tool === "items" ? (
            itemsInspector
          ) : (
            sheetsInspector
          )}
        </>
      }
    >
      <MajesticInteriorsStage
        kind="colour"
        project={project}
        outside={outside}
        ambient={ambient}
        lamps={simple.lamps}
        daylight={outside ? null : daylight}
        outsideReach={scene.report?.reach || 0}
        entry={{ label: interior.title, serverSource: true }}
        unit={unit}
        catalog={{ ...catalog, add: undefined }}
        scene={scene}
        title={label}
        look={null}
        sheets={sheets.part}
        sheetTool={tool === "sheets"}
        sheetDecals
        onSheet={framePending ? null : sheets.onSheetPick}
        selected={tool === "sheets" ? sheets.sheet : null}
        onAim={framePending ? null : tool === "simple" ? (surface) => setSimpleTab(groupOfSurface(surface)) : sheets.onAim}
        /* Пока выбирают места картинки, щелчок по вещи остаётся щелчком по листу, а не уводит в «Предметы». */
        onThing={
          framePending || (tool === "sheets" && sheets.placing)
            ? null
            : (number, hit) => {
                if (roomGate(hit || { entity: number })) return;
                /* В новом виде (V1) щелчок по вещи берёт эту вещь, а не группу «Всё сразу» — как в любом другом инструменте. */
                if (tool === "simple" && !v1) setSimpleTab("objects");
                else items.onThing(number, hit);
              }
        }
        onCamera={editor.onCamera}
        items={stageItems}
        onAsset={onFrameAsset}
        hiddenEntities={items.hiddenEntities}
        entityLooks={items.entityLooks}
        eyeFix={settleEye}
        focusAsset={focusAsset}
        flightAll={Boolean(table)}
        openings={outside ? null : scene.openings || null}
        cells={outside ? null : scene.cells || null}
        flyRoom={flight}
        onEye={floors.length > 1 ? onEye : null}
        hitGate={framePending ? null : roomGate}
        foreignHit={framePending ? null : foreignHit}
        portalBackdrop={portalBackdropOf(scene, { outside })}
        portalSky={loadPortalSky}
        street={street}
        {...stageLoad}
        sheetShine={sheets.shine}
        sheetOverride={sheetFrame.override}
        mark={simple.mark}
        modelsStage={modelsStage}
        overlay={
          framePending ? null : (
            <>
              {models.bar}
              {wallsBar}
            </>
          )
        }
      />
      {sheetFrame.probes}
      {editor.works.dialogs}
      {installReport.dialog}
      {installPlan.dialog}
      {editor.rollbackAsk && <ServerRollbackDialog ask={editor.rollbackAsk} />}
    </EditorShell>
  );
}
