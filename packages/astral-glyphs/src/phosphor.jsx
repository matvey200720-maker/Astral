// Слой совместимости: знаки набора Astral под именами и свойствами Phosphor.
// Окна и сайт по-прежнему пишут <Heart weight="fill" size={18} />, а рисуется
// знак набора (холст 24, штрих 1,5, цвет от текста). Всё, чего в списках ниже
// нет, приходит из @phosphor-icons/react как есть: явный экспорт сильнее общего.
//
// Каждый знак — отдельное верхнеуровневое объявление, чтобы сборщик мог выбросить
// неиспользуемые; имена выставляются списками export по группам.

import { Children, cloneElement as cloneWith, isValidElement as isNode } from "react";
import * as pack from "./index.js";

export * from "@phosphor-icons/react";

const LOOK = { ink: "currentColor", baseClass: "astral-glyph", extent: "1em" };

// Класс корня: свой всегда, класс вызывающего идёт через пробел следом.
const classOf = (extra) => (extra ? `${LOOK.baseClass} ${extra}` : LOOK.baseClass);

// Порядок правил — порядок ключей в style: цвет, поворот, зеркало. Ключи вызывающего
// дописываются после них и перекрывают одноимённые на месте.
function styleOf(color, turn, flipped, own) {
  const style = {};
  if (color) style.color = color;
  if (turn) style.rotate = `${turn}deg`;
  if (flipped) style.scale = "-1 1";
  return Object.assign(style, own);
}

const keepAsDrawn = (glyph) => glyph;

// Контурная запись (weight="regular"): правятся только прямые дети знака —
// фрагмент и `g` считаются одним элементом; залитые становятся пустыми внутри.
function outlineSolids(glyph) {
  const hollow = (node) =>
    isNode(node) && node.props.fill === LOOK.ink ? cloneWith(node, { fill: "none", stroke: undefined }) : node;
  return cloneWith(glyph, undefined, Children.map(glyph.props.children, hollow));
}

// turn — поворот в градусах (один рисунок на четыре направления), mirror —
// зеркальная запись знака, fillable — знак, который при weight="fill" целиком
// заливается. Прочие свойства идут функции знака последними и сильнее адаптера.
// Рисунок меняют лишь два слова начертания (fill и regular); остальные только метят data-weight.
function adapt(draw, turn = 0, mirror = false, fillable = false) {
  return function AstralIcon({ size, weight, ...others }) {
    const { color, mirrored, style, className, ...rest } = others;
    const extent = size ?? LOOK.extent;
    const props = {
      width: extent,
      height: extent,
      className: classOf(className),
      "data-weight": weight || undefined,
    };
    if (fillable && weight === "fill") props.fill = LOOK.ink;
    props.style = styleOf(color, turn, mirror !== Boolean(mirrored), style);

    const finish = weight === "regular" ? outlineSolids : keepAsDrawn;
    return finish(draw(Object.assign(props, rest)));
  };
}

// Варианты одного рисунка: повёрнутый, зеркальный, заливаемый.
const turned = (draw, degrees) => adapt(draw, degrees);
const flipped = (draw) => adapt(draw, 0, true);
const filled = (draw) => adapt(draw, 0, false, true);

// ----- Разделы приложения -----

const House = adapt(pack.GlyphHome);
const SquaresFour = adapt(pack.GlyphCatalog);
const Wrench = adapt(pack.GlyphWorkshop);
const Books = adapt(pack.GlyphLibrary);
const Stack = adapt(pack.GlyphLayers);
const DownloadSimple = adapt(pack.GlyphDownload);
const UploadSimple = adapt(pack.GlyphUpload);
const GearSix = adapt(pack.GlyphSettings);
const Gauge = adapt(pack.GlyphPerformance);
const GraphicsGlyph = adapt(pack.GlyphGraphics);
const DlssGlyph = adapt(pack.GlyphDlss);
const WeaponModelGlyph = adapt(pack.GlyphPistol);

export {
  House,
  SquaresFour,
  Wrench,
  Books,
  Stack,
  DownloadSimple,
  UploadSimple,
  UploadSimple as Upload,
  GearSix,
  GearSix as Gear,
  Gauge,
  GraphicsGlyph,
  DlssGlyph,
  WeaponModelGlyph,
};

// ----- Стрелки и галочки: один рисунок, повёрнутый на нужный угол -----

const ArrowRight = adapt(pack.GlyphArrow);
const ArrowLeft = turned(pack.GlyphArrow, 180);
const ArrowUp = turned(pack.GlyphArrow, 270);
const ArrowDown = turned(pack.GlyphArrow, 90);
const CaretRight = adapt(pack.GlyphCaret);
const CaretLeft = turned(pack.GlyphCaret, 180);
const CaretUp = turned(pack.GlyphCaret, 270);
const CaretDown = turned(pack.GlyphCaret, 90);

export {
  ArrowRight,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  CaretRight,
  CaretLeft,
  CaretUp,
  CaretDown,
};

// ----- Правка и действия -----

const Plus = adapt(pack.GlyphPlus);
const X = adapt(pack.GlyphClose);
const Check = adapt(pack.GlyphCheck);
const Trash = adapt(pack.GlyphTrash);
const PencilSimple = adapt(pack.GlyphPencil);
const Copy = adapt(pack.GlyphCopy);
const FolderOpen = adapt(pack.GlyphFolder);
const MagnifyingGlass = adapt(pack.GlyphSearch);
const DotsThree = adapt(pack.GlyphMore);
const ArrowCounterClockwise = adapt(pack.GlyphUndo);
const ArrowClockwise = flipped(pack.GlyphUndo);
const Play = adapt(pack.GlyphPlay);
const Pause = adapt(pack.GlyphPause);
const ArrowSquareOut = adapt(pack.GlyphExternal);
const FloppyDisk = adapt(pack.GlyphSave);
const ShareNetwork = adapt(pack.GlyphShare);

export {
  Plus,
  X,
  Check,
  Trash,
  PencilSimple,
  PencilSimple as PencilSimpleLine,
  PencilSimple as Pencil,
  Copy,
  FolderOpen,
  FolderOpen as Folder,
  FolderOpen as FolderSimple,
  MagnifyingGlass,
  DotsThree,
  ArrowCounterClockwise,
  ArrowClockwise,
  Play,
  Pause,
  ArrowSquareOut,
  FloppyDisk,
  ShareNetwork,
};

// ----- Состояния и подсказки -----

const Question = adapt(pack.GlyphHelp);
const Info = adapt(pack.GlyphInfo);
const Warning = adapt(pack.GlyphWarning);
const WarningCircle = adapt(pack.GlyphAlert);
const CheckCircle = adapt(pack.GlyphSuccess);
const CircleNotch = adapt(pack.GlyphSpinner);
const Eye = adapt(pack.GlyphVisible);
const EyeSlash = adapt(pack.GlyphHidden);

export {
  Question,
  Info,
  Warning,
  WarningCircle,
  CheckCircle,
  CircleNotch,
  Eye,
  EyeSlash,
};

// ----- Избранное, доступ и люди -----

const Heart = filled(pack.GlyphFavorite);
const Star = filled(pack.GlyphRating);
const Lock = adapt(pack.GlyphLock);
const ShieldCheck = adapt(pack.GlyphSafeInstall);
const Lightning = filled(pack.GlyphQuickLaunch);
const User = adapt(pack.GlyphUser);
const Users = adapt(pack.GlyphUsers);
const Package = adapt(pack.GlyphPackage);
const Sparkle = adapt(pack.GlyphSparkle);

export {
  Heart,
  Star,
  Lock,
  Lock as LockKey,
  ShieldCheck,
  Lightning,
  User,
  Users,
  Package,
  Sparkle,
};

// ----- Редактор: кисти, выделение и карта -----

const ImageSquare = adapt(pack.GlyphImage);
const Crosshair = adapt(pack.GlyphCrosshair);
const Swatches = adapt(pack.GlyphSwatches);
const TextT = adapt(pack.GlyphText);
const TextAa = adapt(pack.GlyphTypeface);
const Palette = adapt(pack.GlyphPalette);
const PaintBrush = adapt(pack.GlyphBrush);
const PaintBucket = adapt(pack.GlyphBucket);
const Eraser = adapt(pack.GlyphEraser);
const Eyedropper = adapt(pack.GlyphPicker);
const Cursor = adapt(pack.GlyphPointer);
const MapPin = adapt(pack.GlyphPin);
const Shapes = adapt(pack.GlyphShapes);
const Sun = adapt(pack.GlyphSun);
const Cube = adapt(pack.GlyphCube);
const Target = adapt(pack.GlyphTarget);
const Mountains = adapt(pack.GlyphRelief);
const Sticker = adapt(pack.GlyphSticker);
const ArrowsOut = adapt(pack.GlyphExpand);
const SlidersHorizontal = adapt(pack.GlyphSliders);
const MapTrifold = adapt(pack.GlyphMap);
const Camera = adapt(pack.GlyphCamera);
const MagicWand = adapt(pack.GlyphWand);
const CircleHalf = adapt(pack.GlyphContrast);
const Polygon = adapt(pack.GlyphPolygon);
const PaintBrushBroad = adapt(pack.GlyphBroadBrush);
const FlipHorizontal = adapt(pack.GlyphFlip);
const BoundingBox = adapt(pack.GlyphGroup);
const SelectionSlash = adapt(pack.GlyphUngroup);
const PenNib = adapt(pack.GlyphPenNib);
const PencilLine = adapt(pack.GlyphPencilLine);
const Crop = adapt(pack.GlyphCrop);
const Intersect = adapt(pack.GlyphIntersect);
const CirclesThree = adapt(pack.GlyphRings);
const LineSegments = adapt(pack.GlyphSegments);
const Scissors = adapt(pack.GlyphScissors);
const CrosshairSimple = adapt(pack.GlyphScope);
const Compass = adapt(pack.GlyphCompass);
const MapPinSimple = adapt(pack.GlyphPinSimple);
const MapPinLine = adapt(pack.GlyphPinLine);

export {
  ImageSquare,
  ImageSquare as Image,
  ImageSquare as ImageIcon,
  Crosshair,
  Swatches,
  TextT,
  TextAa,
  Palette,
  PaintBrush,
  PaintBucket,
  Eraser,
  Eyedropper,
  Cursor,
  Cursor as CursorClick,
  MapPin,
  Shapes,
  Sun,
  Cube,
  Target,
  Mountains,
  Sticker,
  ArrowsOut,
  ArrowsOut as ArrowsOutSimple,
  SlidersHorizontal,
  MapTrifold,
  Camera,
  MagicWand,
  CircleHalf,
  Polygon,
  PaintBrushBroad,
  FlipHorizontal,
  BoundingBox,
  SelectionSlash,
  PenNib,
  PenNib as PenNibStraight,
  PencilLine,
  Crop,
  Intersect,
  CirclesThree,
  LineSegments,
  Scissors,
  CrosshairSimple,
  Compass,
  MapPinSimple,
  MapPinLine,
};

// ----- Время, фигуры и списки -----

const ArrowsClockwise = adapt(pack.GlyphRefresh);
const Clock = adapt(pack.GlyphClock);
const ClockCounterClockwise = adapt(pack.GlyphHistory);
const Shield = adapt(pack.GlyphShield);
const Square = adapt(pack.GlyphSquare);
const Circle = filled(pack.GlyphCircle);
const CircleDashed = adapt(pack.GlyphEmpty);
const MagnifyingGlassPlus = adapt(pack.GlyphZoomIn);
const ArrowsOutCardinal = adapt(pack.GlyphMove);
const Shuffle = adapt(pack.GlyphShuffle);
const ListBullets = adapt(pack.GlyphList);
const Rows = adapt(pack.GlyphRows);
const Columns = adapt(pack.GlyphColumns);
const GridFour = adapt(pack.GlyphGrid);
const SidebarSimple = adapt(pack.GlyphSidebar);
const StackSimple = adapt(pack.GlyphSheets);

export {
  ArrowsClockwise,
  Clock,
  ClockCounterClockwise,
  Shield,
  Square,
  Circle,
  CircleDashed,
  MagnifyingGlassPlus,
  ArrowsOutCardinal,
  Shuffle,
  ListBullets,
  Rows,
  Columns,
  GridFour,
  SidebarSimple,
  StackSimple,
};

// ----- Отметки, ссылки и календарь -----

const XCircle = adapt(pack.GlyphCrossCircle);
const MinusCircle = adapt(pack.GlyphMinusCircle);
const PlusCircle = adapt(pack.GlyphPlusCircle);
const Minus = adapt(pack.GlyphMinus);
const LockOpen = adapt(pack.GlyphUnlock);
const Prohibit = adapt(pack.GlyphProhibit);
const Seal = adapt(pack.GlyphBadge);
const SealCheck = adapt(pack.GlyphBadgeCheck);
const CheckSquare = adapt(pack.GlyphCheckBox);
const RadioButton = adapt(pack.GlyphRadio);
const Link = adapt(pack.GlyphLink);
const CalendarBlank = adapt(pack.GlyphCalendar);
const UserCircle = adapt(pack.GlyphUserCircle);
const UsersThree = adapt(pack.GlyphCrew);
const Bell = adapt(pack.GlyphBell);
const SignOut = adapt(pack.GlyphSignOut);
const Translate = adapt(pack.GlyphLanguage);
const Globe = adapt(pack.GlyphGlobe);
const HourglassMedium = adapt(pack.GlyphHourglass);
const Code = adapt(pack.GlyphCode);
const Scan = adapt(pack.GlyphScan);
const Images = adapt(pack.GlyphImages);
const ImageBroken = adapt(pack.GlyphImageBroken);

export {
  XCircle,
  MinusCircle,
  PlusCircle,
  Minus,
  LockOpen,
  Prohibit,
  Seal,
  SealCheck,
  CheckSquare,
  RadioButton,
  Link,
  Link as LinkSimple,
  CalendarBlank,
  UserCircle,
  UsersThree,
  Bell,
  SignOut,
  Translate,
  Globe,
  Globe as GlobeSimple,
  HourglassMedium,
  Code,
  Scan,
  Images,
  ImageBroken,
};

// ----- Стрелки-вариации, файлы и заметки -----

const ArrowLineRight = adapt(pack.GlyphArrowToEnd);
const ArrowLineLeft = turned(pack.GlyphArrowToEnd, 180);
const CaretDoubleRight = adapt(pack.GlyphCaretDouble);
const CaretDoubleLeft = turned(pack.GlyphCaretDouble, 180);
const ArrowBendDownRight = adapt(pack.GlyphArrowBend);
const ArrowsDownUp = adapt(pack.GlyphSort);
const ArrowFatLineUp = adapt(pack.GlyphLevelUp);
const Broadcast = adapt(pack.GlyphBroadcast);
const Presentation = adapt(pack.GlyphBillboard);
const ArrowUUpLeft = adapt(pack.GlyphUndo);
const ArrowUUpRight = flipped(pack.GlyphUndo);
const FileText = adapt(pack.GlyphFileText);
const FileZip = adapt(pack.GlyphFileArchive);
const FileImage = adapt(pack.GlyphFileImage);
const FileCode = adapt(pack.GlyphFileCode);
const FileMagnifyingGlass = adapt(pack.GlyphFileSearch);
const ClipboardText = adapt(pack.GlyphClipboard);
const NotePencil = adapt(pack.GlyphNote);

export {
  ArrowLineRight,
  ArrowLineLeft,
  CaretDoubleRight,
  CaretDoubleLeft,
  ArrowBendDownRight,
  ArrowsDownUp,
  ArrowFatLineUp,
  Broadcast,
  Presentation,
  ArrowUUpLeft,
  ArrowUUpRight,
  FileText,
  FileZip,
  FileImage,
  FileCode,
  FileMagnifyingGlass,
  ClipboardText,
  NotePencil,
};

// ----- Звук, видео и соцсети -----

const SpeakerHigh = adapt(pack.GlyphSpeaker);
const SpeakerLow = adapt(pack.GlyphSpeakerLow);
const Waveform = adapt(pack.GlyphWaveform);
const WaveSine = adapt(pack.GlyphSine);
const MusicNotes = adapt(pack.GlyphMusic);
const Disc = adapt(pack.GlyphDisc);
const FilmStrip = adapt(pack.GlyphFilm);
const FilmSlate = adapt(pack.GlyphClapper);
const Playlist = adapt(pack.GlyphPlaylist);
const Stop = adapt(pack.GlyphStop);
const StopCircle = adapt(pack.GlyphStopCircle);
const SkipForward = adapt(pack.GlyphSkip);
const DiscordLogo = adapt(pack.GlyphDiscord);
const YoutubeLogo = adapt(pack.GlyphYouTube);
const TelegramLogo = adapt(pack.GlyphTelegram);

export {
  SpeakerHigh,
  SpeakerLow,
  Waveform,
  WaveSine,
  MusicNotes,
  Disc,
  FilmStrip,
  FilmSlate,
  Playlist,
  Stop,
  StopCircle,
  SkipForward,
  DiscordLogo,
  YoutubeLogo,
  TelegramLogo,
  TelegramLogo as PaperPlaneTilt,
};

// ----- Погода, природа и города -----

const Cloud = adapt(pack.GlyphCloud);
const CloudRain = adapt(pack.GlyphCloudRain);
const CloudSun = adapt(pack.GlyphCloudSun);
const CloudFog = adapt(pack.GlyphCloudFog);
const CloudLightning = adapt(pack.GlyphCloudLightning);
const CloudSnow = adapt(pack.GlyphCloudSnow);
const CloudArrowDown = adapt(pack.GlyphCloudDown);
const CloudArrowUp = adapt(pack.GlyphCloudUp);
const CloudSlash = adapt(pack.GlyphCloudOff);
const Snowflake = adapt(pack.GlyphSnowflake);
const Rainbow = adapt(pack.GlyphRainbow);
const Wind = adapt(pack.GlyphWind);
const Waves = adapt(pack.GlyphWaves);
const Fire = adapt(pack.GlyphFire);
const Spiral = adapt(pack.GlyphSpiral);
const ShootingStar = adapt(pack.GlyphShootingStar);
const Tree = adapt(pack.GlyphTree);
const Leaf = adapt(pack.GlyphLeaf);
const Plant = adapt(pack.GlyphPlant);
const Moon = adapt(pack.GlyphMoon);
const SunDim = adapt(pack.GlyphSunDim);
const Drop = adapt(pack.GlyphDrop);
const Planet = adapt(pack.GlyphPlanet);
const Rocket = adapt(pack.GlyphRocket);
const Atom = adapt(pack.GlyphAtom);
const Lightbulb = adapt(pack.GlyphLightbulb);
const Lamp = adapt(pack.GlyphLamp);
const Buildings = adapt(pack.GlyphBuildings);
const Factory = adapt(pack.GlyphFactory);
const Warehouse = adapt(pack.GlyphWarehouse);
const Wall = adapt(pack.GlyphWall);
const Door = adapt(pack.GlyphDoor);
const Ladder = adapt(pack.GlyphLadder);
const RoadHorizon = adapt(pack.GlyphRoad);
const Airplane = adapt(pack.GlyphAirplane);
const Bus = adapt(pack.GlyphBus);
const Car = adapt(pack.GlyphCar);
const Anchor = adapt(pack.GlyphAnchor);

export {
  Cloud,
  CloudRain,
  CloudSun,
  CloudFog,
  CloudLightning,
  CloudSnow,
  CloudArrowDown,
  CloudArrowUp,
  CloudSlash,
  Snowflake,
  Rainbow,
  Wind,
  Waves,
  Fire,
  Spiral,
  ShootingStar,
  Tree,
  Leaf,
  Plant,
  Moon,
  SunDim,
  Drop,
  Planet,
  Rocket,
  Atom,
  Lightbulb,
  Lamp,
  Buildings,
  Factory,
  Warehouse,
  Wall,
  Door,
  Ladder,
  RoadHorizon,
  Airplane,
  Bus,
  Car,
  Anchor,
};

// ----- Магазин, игры, одежда и награды -----

const Storefront = adapt(pack.GlyphStorefront);
const ShoppingBag = adapt(pack.GlyphShoppingBag);
const ShoppingCart = adapt(pack.GlyphShoppingCart);
const GameController = adapt(pack.GlyphGamepad);
const Skull = adapt(pack.GlyphSkull);
const Knife = adapt(pack.GlyphKnife);
const Sword = adapt(pack.GlyphSword);
const Bomb = adapt(pack.GlyphBomb);
const HandFist = adapt(pack.GlyphFist);
const HandPalm = adapt(pack.GlyphPalm);
const PersonSimpleWalk = adapt(pack.GlyphWalk);
const FaceMask = adapt(pack.GlyphFaceMask);
const Stethoscope = adapt(pack.GlyphStethoscope);
const Heartbeat = adapt(pack.GlyphHeartbeat);
const Pulse = adapt(pack.GlyphPulse);
const Robot = adapt(pack.GlyphRobot);
const TShirt = adapt(pack.GlyphClothing);
const BaseballCap = adapt(pack.GlyphCap);
const Eyeglasses = adapt(pack.GlyphGlasses);
const HandbagSimple = adapt(pack.GlyphHandbag);
const Pants = adapt(pack.GlyphPants);
const Sneaker = adapt(pack.GlyphSneaker);
const CoatHanger = adapt(pack.GlyphHanger);
const SuitcaseSimple = adapt(pack.GlyphSuitcase);
const MaskHappy = adapt(pack.GlyphMask);
// Бороды у Phosphor нет: знак набора идёт под собственным именем (слот «Борода» мастерской одежды, 14.11.2026).
const Beard = adapt(pack.GlyphBeard);
const Alien = adapt(pack.GlyphAlien);
const Butterfly = adapt(pack.GlyphButterfly);
const Ghost = adapt(pack.GlyphGhost);
const SmileyXEyes = adapt(pack.GlyphKnockedOut);
const Diamond = adapt(pack.GlyphDiamond);
const DiceFive = adapt(pack.GlyphDice);
const Bone = adapt(pack.GlyphBone);
const Baseball = adapt(pack.GlyphBaseball);
const Scroll = adapt(pack.GlyphScroll);
const Trophy = adapt(pack.GlyphTrophy);
const Medal = adapt(pack.GlyphMedal);
const Gift = adapt(pack.GlyphGift);
const Coin = adapt(pack.GlyphCoin);
const CurrencyDollar = adapt(pack.GlyphDollar);
const Tag = adapt(pack.GlyphTag);
const Flag = adapt(pack.GlyphFlag);
const FlagBanner = adapt(pack.GlyphBanner);

export {
  Storefront,
  ShoppingBag,
  ShoppingCart,
  GameController,
  Skull,
  Knife,
  Sword,
  Bomb,
  HandFist,
  HandPalm,
  HandPalm as HandGrabbing,
  PersonSimpleWalk,
  FaceMask,
  Stethoscope,
  Heartbeat,
  Pulse,
  Robot,
  TShirt,
  BaseballCap,
  Eyeglasses,
  HandbagSimple,
  Pants,
  Sneaker,
  CoatHanger,
  SuitcaseSimple,
  MaskHappy,
  Beard,
  Alien,
  Butterfly,
  Ghost,
  SmileyXEyes,
  Diamond,
  DiceFive,
  Bone,
  Baseball,
  Scroll,
  Trophy,
  Medal,
  Gift,
  Coin,
  CurrencyDollar,
  Tag,
  Flag,
  FlagBanner,
};

// ----- Железо и устройства -----

const HardDrives = adapt(pack.GlyphDrives);
const Monitor = adapt(pack.GlyphMonitor);
const DesktopTower = adapt(pack.GlyphDesktop);
const GraphicsCard = adapt(pack.GlyphGraphicsCard);
const Laptop = adapt(pack.GlyphLaptop);
const Memory = adapt(pack.GlyphMemory);
const Cpu = adapt(pack.GlyphCpu);
const Keyboard = adapt(pack.GlyphKeyboard);
const List = adapt(pack.GlyphMenu);
const EnvelopeSimple = adapt(pack.GlyphMail);
const Ticket = adapt(pack.GlyphTicket);

export {
  HardDrives,
  HardDrives as HardDrive,
  Monitor,
  Monitor as Desktop,
  DesktopTower,
  GraphicsCard,
  Laptop,
  Memory,
  Cpu,
  Keyboard,
  List,
  EnvelopeSimple,
  Ticket,
};

// ----- Поздние добавления -----

const MagnifyingGlassMinus = adapt(pack.GlyphZoomOut);
const ArrowsIn = adapt(pack.GlyphCollapse);
const ArrowsLeftRight = adapt(pack.GlyphSwap);
const ArrowsMerge = adapt(pack.GlyphMerge);
const Bandaids = adapt(pack.GlyphBandage);
const Lasso = adapt(pack.GlyphLasso);
const Selection = adapt(pack.GlyphSelection);
const Stamp = adapt(pack.GlyphStamp);
const Tire = adapt(pack.GlyphTire);
const Bank = adapt(pack.GlyphBank);
const MapPinArea = adapt(pack.GlyphPinArea);
const Faders = turned(pack.GlyphSliders, 90);

export {
  MagnifyingGlassMinus,
  ArrowsIn,
  ArrowsLeftRight,
  ArrowsMerge,
  Bandaids,
  Lasso,
  Selection,
  Stamp,
  Tire,
  Bank,
  MapPinArea,
  Faders,
};
