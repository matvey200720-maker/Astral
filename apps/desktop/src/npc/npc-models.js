/*
 * Проверка редактора NPC (12.12.2026): какие модели людей-NPC проверяем и откуда игра их читает.
 *
 * Модель NPC — четыре файла в одном вложенном архиве (`.yft` скелет и физика, `.ydd` части тела, `.ytd` листы цвета, `.ymt` описание частей).
 * Лежат они не там, где их ищет глаз: у парковщика и у полицейской есть и базовая копия (`x64e.rpf`, `x64v.rpf`), и более поздняя в
 * дополнении Rockstar (`patchday3ng`, `patchday4ng`), а игра берёт ту, что смонтирована позже, — дополнение. Поэтому файл «в базе» править
 * бесполезно, а сами архивы игры (`x64*.rpf`, `dlc.rpf`) трогать нельзя: к ним жёсткими ссылками привязаны чужие песочницы.
 *
 * Путь, которым игра сама подменяет файлы дополнения, — заплатка в `update.rpf`: целый вложенный архив
 * `dlc_patch/<пак>/<путь вложенного архива>` (у Rockstar 203 такие, каждая — полная замена вложенного архива пака). Для базовых архивов то же
 * делает `update.rpf:x64/<путь>.rpf`. Пишется один файл игры — `update/update.rpf` (жёстких ссылок у него нет).
 */

/** Нижний регистр, без лишнего. */
const lower = (value) => String(value || "").toLowerCase();

/**
 * Модели проверки. `layers` — места файлов модели от базы к последнему (то, что игра смонтирует последним, стоит последним).
 * `place` — «метка:вложенный архив» для читателя игры (`game-archive-reader.js`).
 */
export const NPC_MODELS = Object.freeze([
  Object.freeze({
    id: "s_m_y_valet_01",
    name: "Парковщик",
    gender: "male",
    /* Что он играет, стоя без дела: клип `base` словаря в `clip_amb@.rpf` и набор клипов, по которому его берут сценарии игры. */
    idle: Object.freeze({
      dictionary: "amb@world_human_stand_impatient@male@no_sign@base.ycd",
      clip: "base",
      clipSet: "AMB@WORLD_HUMAN_STAND_IMPATIENT_MALE@BASE",
    }),
    layers: Object.freeze([
      Object.freeze({
        kind: "base",
        label: "x64e.rpf",
        nested: "models/cdimages/componentpeds_s_m_y.rpf",
      }),
      Object.freeze({
        kind: "dlc",
        pack: "patchday3ng",
        label: "update/x64/dlcpacks/patchday3ng/dlc.rpf",
        nested: "x64/models/cdimages/patchday3ng.rpf",
      }),
    ]),
  }),
  Object.freeze({
    id: "s_f_y_cop_01",
    name: "Полицейская",
    gender: "female",
    layers: Object.freeze([
      Object.freeze({
        kind: "base",
        label: "x64v.rpf",
        nested: "models/cdimages/componentpeds_s_f_y.rpf",
      }),
      Object.freeze({
        kind: "dlc",
        pack: "patchday4ng",
        label: "update/x64/dlcpacks/patchday4ng/dlc.rpf",
        nested: "x64/models/cdimages/patchday4ng.rpf",
      }),
    ]),
  }),
]);

/**
 * Сюжетные педы (`ig_`, `csb_`): пола в id нет, он известен только по персонажу. Остальные считаются мужскими. Список —
 * женские; пол нужен подбору «моделей того же пола» и подгонке своей модели (кость таза и руки).
 */
export const STORY_FEMALE_IDS = Object.freeze(
  new Set([
    "csb_abigail",
    "csb_anita",
    "csb_bride",
    "csb_denise_friend",
    "csb_maude",
    "csb_paige",
    "csb_stripper_01",
    "csb_stripper_02",
    "csb_tonya",
    "ig_abigail",
    "ig_ashley",
    "ig_beverly",
    "ig_bride",
    "ig_janet",
    "ig_jewelass",
    "ig_magenta",
    "ig_marnie",
    "ig_maryann",
    "ig_maude",
    "ig_michelle",
    "ig_mrsphillips",
    "ig_natalia",
    "ig_paige",
    "ig_talina",
    "ig_tanisha",
    "ig_tonya",
  ]),
);

/** Общий вид id человека: любая часть до пола может быть (`a_m_y_`, `mp_f_`, `mp_g_m_`, `g_f_`). */
const GENDER_IN_ID = /^(?:[a-z]_([mf])_|mp_([mf])_|mp_g_([mf])_|g_([mf])_)/;

/**
 * Пол педа по id: `male`, `female` или `null` (животные, служебные модели). У `ig_`/`csb_` пол — по списку женских
 * персонажей `STORY_FEMALE_IDS`, остальные мужские.
 */
export function genderOfPed(id) {
  const stem = lower(id);
  if (/^(?:a_c_|slod_|hc_|cs_|player_)/.test(stem)) return null;
  const match = GENDER_IN_ID.exec(stem);
  if (match)
    return (match[1] || match[2] || match[3] || match[4]) === "f"
      ? "female"
      : "male";
  if (/^(?:ig_|csb_)/.test(stem))
    return STORY_FEMALE_IDS.has(stem) ? "female" : "male";
  return null;
}

export const NPC_FILE_EXTENSIONS = Object.freeze(["ydd", "yft", "ytd", "ymt"]);

export const npcModelById = (id) =>
  NPC_MODELS.find((model) => model.id === lower(id)) || null;

/** Место файла модели в слое: `метка:вложенный архив/имя`. */
export const layerEntryAt = (layer, name) =>
  `${layer.label}:${layer.nested}/${name}`;

/** Слой, который игра читает последним: дополнение выше базы. */
export const effectiveLayer = (model) => model.layers[model.layers.length - 1];

/**
 * Куда писать подмену, чтобы игра её увидела, и ничего, кроме `update.rpf`, не менялось.
 * Дополнение — заплатка `dlc_patch/<пак>/<вложенный архив>`; база — `<вложенный архив>` в корне `x64/` самого `update.rpf`.
 */
export function overlayTarget(layer) {
  if (layer.kind === "dlc")
    return `dlc_patch/${lower(layer.pack)}/${layer.nested}`;
  return `x64/${layer.nested}`;
}

/* Словари стоячих и «рабочих» поз `amb@world_human_*@…@base.ycd`: у каждого есть клип `base`, ровно его и переносим. */
const ANIMATION_SOURCE =
  /^amb@world_human_[a-z0-9_]+(?:@[a-z0-9_]+)*@base\.ycd$/;

/** Имя словаря анимации, если оно годится как источник (форма имени), иначе `""`. */
export const animationSourceName = (name) =>
  ANIMATION_SOURCE.test(lower(name)) ? lower(name) : "";

/** Запись состояния и заплатки общего архива анимаций: одна на всех педов (у них один `clip_amb@.rpf`). */
export const CLIPS_ID = "clips";

/** Анимации: словарь в `x64c.rpf`, заплатка — целый вложенный архив в `update.rpf:x64/…` (его размер ~29 МБ). */
export const AMBIENT_CLIP_ARCHIVE = Object.freeze({
  label: "x64c.rpf",
  nested: "anim/ingame/clip_amb@.rpf",
  overlay: "x64/anim/ingame/clip_amb@.rpf",
});
