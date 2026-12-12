/*
 * Мастерская звуков, вариант 1 «на месте строки» (только альфа: `workshopV1Enabled()`).
 *
 * Слово владельца 10.12.2026 (правка 5): «очень много накинуто информации, ты теряешься» — на виду только список звуков, «прослушать» и
 * «заменить»; подробности — в раскрытой строке. Поэтому у строки две кнопки (▶ и свой файл), вторая строка — чем звучит сейчас, а галерея
 * звуков, обрезка своего файла и ручки («Тонкая настройка», свёрнута) — только под раскрытой строкой.
 *
 * Три списка — три вкладки студии: стволы (строка — ствол, группами как на полке), попадания (голова и тело), окружение (строка — группа
 * каналов, внутри — каналы плитками и громкость взятого). Правка, звук и установка — те же, что у прежнего вида (`SoundKitStudio`): списки
 * только зовут его обработчики.
 */
import { useMemo, useRef } from "react";
import { weaponSoundsByGroup } from "@modovik/sound-studio";
import {
  SOUND_MIX_CHANNELS,
  SOUND_MIX_GROUPS,
  SOUND_MIX_OFF,
  SOUND_MIX_PRESETS,
} from "@modovik/sound-studio/sound-mix";
import Button from "../../../ui/Button.jsx";
import {
  ArrowCounterClockwise,
  Play,
  Prohibit,
  SpeakerLow,
  Skull,
  UploadSimple,
  User,
  Waveform,
} from "../../../ui/icons.jsx";
import {
  V1AllAtOnce,
  V1Divider,
  V1Fine,
  V1Gallery,
  V1Group,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../ui/v1/index.js";
import { useGameWeaponIcons } from "../gun/useGameWeaponIcons.js";
import { MIX_ICONS, MixSlider, mixLevelText } from "./MixStage.jsx";
import {
  CombatHint,
  FitLine,
  HIT_SOUND_SHORT_SECONDS,
  ShortHint,
  ToneSection,
  hitSoundSeconds,
} from "./SoundKitInspector.jsx";
import { PresetIcon } from "./SoundKitPresets.jsx";
import TrimWaveform from "./TrimWaveform.jsx";
import { weaponImage } from "./WeaponPicker.jsx";
import { SOUND_FILE_ACCEPT } from "./sound-drop.js";
import { silenceBounds } from "./sound-fx.js";
import { WEAPON_TEMPLATE_KEYS, findSoundPreset } from "./sound-presets.js";
import { weaponTitle } from "./sound-copy.js";
import { tr, useTr, useUiLanguage } from "../../../../locales/ui.js";
import "./sound-kit-v1.css";

/* Ручек в «Тонкой настройке» (`ToneSection`): уровень 2, тембр 6, пространство 5, время 4. */
const TONE_KNOBS = 17;
/* Тело закрытой строки: строку делает раскрываемой (стрелка, щелчок по шапке открывает её через список), само не рисуется —
   раскрытая строка становится взятым стволом, частью или группой и получает настоящее тело в том же проходе. */
const CLOSED_ROW = <></>;

/* Чем звучит замысел — одним словом для галереи и второй строки. Готовый звук бывает и обработкой голоса игры («Глухой»): он — свой выбор, не «Голос игры». */
export function soundChoice(design) {
  const kind = design?.source?.kind;
  if (!design) return "original";
  if (kind === "file") return "file";
  if (kind === "silent") return "silent";
  if (design.preset) return design.preset;
  return kind === "original" ? "original" : "synth";
}

function soundMeta(design, gameLabel) {
  const choice = soundChoice(design);
  if (choice === "original") return gameLabel;
  if (choice === "file") return tr("Ваш файл");
  if (choice === "silent") return tr("Без выстрела");
  const preset = findSoundPreset(design.preset);
  return preset
    ? tr("Готовый «{title}»").replace("{title}", tr(preset.title))
    : tr("Готовый звук");
}

/* Состояние в игре — плашкой (стоит, ставится) или точкой «есть правки» (ждёт «Применить»). */
function stateMarks(state) {
  if (state === "installed" || state === "foreign")
    return { tag: tr("в игре"), changed: false };
  if (state === "queued") return { tag: tr("ставится…"), changed: false };
  return { tag: null, changed: state === "pending" || state === "leaving" };
}

/* Один выбор файла на список: кнопка строки говорит, для кого файл. */
function useFilePick(onFiles) {
  const input = useRef(null);
  const forId = useRef("");
  const element = (
    <input
      ref={input}
      type="file"
      accept={SOUND_FILE_ACCEPT}
      hidden
      onChange={(event) => {
        const files = event.target.files;
        if (files?.length) onFiles(forId.current, files);
        event.target.value = "";
      }}
    />
  );
  const pick = (id) => {
    forId.current = id;
    input.current?.click();
  };
  return [element, pick];
}

/* ▶ и «свой файл» — на виду у каждой строки. */
function RowTools({
  name,
  canListen = true,
  canReplace = true,
  onListen,
  onReplace,
}) {
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="snd-v1-tool"
        icon={<Play weight="fill" aria-hidden="true" />}
        disabled={!canListen}
        ariaLabel={tr("Прослушать: {0}").replace("{0}", name)}
        title={tr("Прослушать")}
        onClick={onListen}
      />
      <Button
        variant="ghost"
        size="sm"
        className="snd-v1-tool"
        icon={<UploadSimple aria-hidden="true" />}
        disabled={!canReplace}
        ariaLabel={tr("Заменить своим файлом: {0}").replace("{0}", name)}
        title={tr("Заменить своим файлом")}
        onClick={onReplace}
      />
    </>
  );
}

/* Свой файл под галереей: волна с обрезкой, тишина по краям, подгонка длины. */
function OwnFile({ design, asset, guideSeconds, need, onTrim, onFit }) {
  if (asset === null)
    return (
      <p className="snd-kit-hint is-warning">
        {tr(
          "Файла «{name}» больше нет на этом компьютере — загрузите его заново.",
        ).replace("{name}", design.source.assetName)}
      </p>
    );
  if (!asset) return <div className="snd-trim is-pending" aria-hidden="true" />;
  return (
    <div className="snd-v1-file">
      <TrimWaveform
        buffer={asset}
        start={design.fx.trimStart}
        end={design.fx.trimEnd}
        guideSeconds={guideSeconds}
        accent="var(--astral-positive)"
        onChange={onTrim}
      />
      <div className="snd-v1-file-actions">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            const bounds = silenceBounds(asset);
            onTrim({ trimStart: bounds.start, trimEnd: bounds.end });
          }}
        >
          {tr("Обрезать тишину по краям")}
        </Button>
      </div>
      {need && onFit ? (
        <FitLine design={design} asset={asset} need={need} onFit={onFit} />
      ) : null}
    </div>
  );
}

/*
 * Плитка галереи под мышью или в фокусе → её вариант (11.12.2026, слово владельца: звук шаблона — сразу по щелчку): по ней
 * студия заранее собирает звук. Галерея общая, своих меток у плиток нет — вариант ищется по подписи.
 */
function tileChoice(event, items) {
  const tile = event.target?.closest?.(".ui-v1-tile");
  if (!tile || tile.disabled) return null;
  const name = tile.querySelector(".ui-v1-tile-name")?.textContent?.trim();
  return items.find((item) => item.label === name)?.id ?? null;
}

/* Обёртка галереи, которая не меняет раскладку (`display: contents`): наведение и фокус плитки → `onWarm(вариант)`. */
function WarmTiles({ items, onWarm, children }) {
  const last = useRef(null);
  const warm = (event) => {
    const id = tileChoice(event, items);
    if (id === null || id === last.current) return;
    last.current = id;
    onWarm?.(id);
  };
  return (
    <div
      className="snd-v1-warm"
      onPointerOver={warm}
      onFocus={warm}
      onPointerLeave={() => {
        last.current = null;
      }}
    >
      {children}
    </div>
  );
}

const presetItem = (preset) => ({
  id: preset.id,
  label: tr(preset.title),
  title: tr(preset.hint),
  icon: <PresetIcon id={preset.id} />,
});

/* Шаблон ствола: к подсказке — его пределы одной строкой (ведущая 10.12, альфа 155): звук режется по длине дорожек
   ствола-получателя, а свой звук ствола слышит только игрок. Подробно — `sound-presets.js`, `WEAPON_TEMPLATES`. */
const TEMPLATE_LIMITS = "Длина обрезается по стволу, слышно только вам";
const templateTitle = (hint) => `${tr(hint)}\n${tr(TEMPLATE_LIMITS)}`;
const templateItem = (preset) => ({
  ...presetItem(preset),
  title: templateTitle(preset.hint),
});

/**
 * Стволы. Раскрытая строка (`open`) — взятый ствол: кадр стреляет им, правка — его; `open === "all"` — «Всё сразу».
 * `actions`: `{ open(id|null), listen(id), files(id, files), choose(choice, preset?), trim, fit, fx, resetFx, revert(id), remove(id),
 * templateAll(key), resetAll }`. `presets` — шаблоны по группам (`WEAPON_TEMPLATES`): у каждого ствола все готовые звуки, не только
 * своей группы. «Всё сразу» — один шаблон всем (замечание владельца по альфе 154, п. 10): голос игры, без выстрела или шаблон;
 * свой файл у ствола остаётся.
 */
export function WeaponSoundsV1({
  open,
  designs,
  presets,
  stateOf,
  removable,
  canHearGame,
  asset,
  need,
  importing,
  importNotes,
  total,
  actions,
}) {
  useTr();
  const language = useUiLanguage();
  const icons = useGameWeaponIcons();
  const [fileInput, pick] = useFilePick(actions.files);
  /*
   * Кнопки строки (▶ и свой файл) — одни и те же функции на всю жизнь списка: строка V1 перерисовывается, только если в ней
   * поменялось видимое (`row-same.js`), а новые обработчики на каждый показ перерисовывали все 64 строки на любой щелчок
   * (11.12.2026, «Не отвечает» у владельца на 63 изменённых стволах). Зовут они последние `actions` и выбор файла.
   */
  const latest = useRef({ actions, pick });
  latest.current = { actions, pick };
  const rowHandlers = useRef(new Map());
  const handlersOf = (id) => {
    let handlers = rowHandlers.current.get(id);
    if (!handlers) {
      handlers = {
        listen: () => latest.current.actions.listen(id),
        replace: () => latest.current.pick(id),
      };
      rowHandlers.current.set(id, handlers);
    }
    return handlers;
  };
  const groups = useMemo(
    () => weaponSoundsByGroup(),
    // Язык — в зависимостях: названия групп переводятся при отрисовке.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language],
  );
  /* Шаблоны «Всё сразу» — один список на язык. */
  const allItems = useMemo(
    () => [
      {
        id: "original",
        label: tr("Голос игры"),
        icon: <Waveform aria-hidden="true" />,
      },
      {
        id: "silent",
        label: tr("Без выстрела"),
        icon: <Prohibit aria-hidden="true" />,
      },
      ...WEAPON_TEMPLATE_KEYS.map((template) => ({
        id: template.key,
        label: tr(template.title),
        title: templateTitle(template.hint),
        icon: <PresetIcon id={`all:${template.key}`} />,
      })),
    ],
    // Язык — в зависимостях: подписи плиток переводятся при отрисовке.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language],
  );
  const own = Object.keys(designs).length;
  /* Общий выбор «Всё сразу»: ключ, если у всех стволов с голосом игры (кроме своих файлов) стоит одно и то же, иначе пусто. */
  let allTemplate = null;
  for (const group of groups)
    for (const weapon of group.weapons) {
      const design = designs[weapon.id];
      if (!weapon.voice.length || design?.source?.kind === "file") continue;
      const choice = soundChoice(design);
      const key = choice.includes(":")
        ? choice.slice(choice.indexOf(":") + 1)
        : choice;
      if (allTemplate === null) allTemplate = key;
      else if (allTemplate !== key) allTemplate = "";
    }
  allTemplate ||= "";
  return (
    <V1Layers
      className="snd-v1-weapons"
      title={tr("Звуки стволов")}
      count={tr("свой звук: {0} из {1}")
        .replace("{0}", String(own))
        .replace("{1}", String(total))}
      open={open}
      onOpenChange={actions.open}
      footer={<V1ResetBar changed={own} onResetAll={actions.resetAll} />}
    >
      {fileInput}
      <V1AllAtOnce
        summary={tr("Один шаблон на все стволы — свой файл остаётся")}
        applied={allTemplate !== "" && allTemplate !== "original"}
      >
        <WarmTiles items={allItems} onWarm={actions.warmAll}>
          <V1Gallery
            label={tr("Шаблоны")}
            note={String(WEAPON_TEMPLATE_KEYS.length)}
            own={null}
            items={allItems}
            value={allTemplate}
            onChange={(key) => actions.templateAll(key)}
          />
        </WarmTiles>
      </V1AllAtOnce>
      <V1Divider />
      {groups.map((group) => (
        <V1Group key={group.id} title={tr(group.title)}>
          {group.weapons.map((weapon) => {
            const design = designs[weapon.id] || null;
            const voiced = weapon.voice.length > 0;
            const choice = soundChoice(design);
            const marks = stateMarks(stateOf(weapon.id));
            const current = open === weapon.id;
            const items = [
              {
                id: "original",
                label: tr("Голос игры"),
                icon: <Waveform aria-hidden="true" />,
              },
              ...(choice === "file"
                ? [
                    {
                      id: "file",
                      label: tr("Ваш файл"),
                      title: design.source.assetName,
                      icon: <UploadSimple aria-hidden="true" />,
                    },
                  ]
                : []),
              {
                id: "silent",
                label: tr("Без выстрела"),
                icon: <Prohibit aria-hidden="true" />,
              },
              ...(presets[weapon.group] || []).map(templateItem),
            ];
            return (
              <V1Row
                key={weapon.id}
                id={weapon.id}
                title={weaponTitle(weapon)}
                meta={
                  voiced
                    ? soundMeta(design, tr("Голос игры"))
                    : choice === "silent"
                      ? tr("Без выстрела")
                      : tr("Нет своего голоса в игре")
                }
                thumb={
                  weaponImage(weapon, icons) || <Waveform aria-hidden="true" />
                }
                tag={marks.tag}
                changed={marks.changed}
                state={voiced || design ? null : "hidden"}
                tools={
                  voiced ? (
                    <RowTools
                      name={weaponTitle(weapon)}
                      canListen={choice !== "original" || canHearGame}
                      canReplace={!importing}
                      onListen={handlersOf(weapon.id).listen}
                      onReplace={handlersOf(weapon.id).replace}
                    />
                  ) : null
                }
                menu={{
                  onReset: design ? () => actions.revert(weapon.id) : null,
                  extra: removable(weapon.id)
                    ? [
                        {
                          value: "remove-game",
                          label: tr("Убрать из игры"),
                          icon: <SpeakerLow aria-hidden="true" />,
                          onSelect: () => actions.remove(weapon.id),
                        },
                      ]
                    : [],
                }}
              >
                {voiced && current ? (
                  <>
                    <WarmTiles items={items} onWarm={actions.warm}>
                      <V1Gallery
                        label={tr("Звук")}
                        own={{
                          label: tr("Свой звук"),
                          disabled: importing,
                          onClick: () => pick(weapon.id),
                        }}
                        items={items}
                        value={choice}
                        onChange={(id) =>
                          actions.choose(
                            id,
                            (presets[weapon.group] || []).find(
                              (item) => item.id === id,
                            ),
                          )
                        }
                      />
                    </WarmTiles>
                    {importing ? (
                      <p className="snd-kit-hint">{tr("Читаем файл…")}</p>
                    ) : null}
                    {choice === "file" ? (
                      <OwnFile
                        design={design}
                        asset={asset}
                        guideSeconds={need?.seconds || 0}
                        need={need}
                        onTrim={actions.trim}
                        onFit={actions.fit}
                      />
                    ) : null}
                    {importNotes.map((note) => (
                      <p key={note} className="snd-kit-hint">
                        {note}
                      </p>
                    ))}
                    <V1Fine count={TONE_KNOBS}>
                      <ToneSection
                        fx={design?.fx}
                        disabled={choice === "silent"}
                        normalizeLocked={
                          !design || design.source?.kind === "original"
                        }
                        onChange={actions.fx}
                        onReset={actions.resetFx}
                      />
                    </V1Fine>
                  </>
                ) : current ? (
                  /* Ствол без своего голоса (звук берёт у другого): заменить нечем, а выключить выстрелы можно — как у
                     «Без своих выстрелов» в «Всё сразу» (слово владельца 30.10). Строка без этого ничего не давала сделать
                     (сторож `dead-row`, p38 11.12: «Боевой PDW»). */
                  <V1Gallery
                    label={tr("Звук")}
                    own={null}
                    items={items.filter(
                      (item) => item.id === "original" || item.id === "silent",
                    )}
                    value={choice === "silent" ? "silent" : "original"}
                    onChange={(id) => actions.choose(id)}
                  />
                ) : (
                  CLOSED_ROW
                )}
              </V1Row>
            );
          })}
        </V1Group>
      ))}
    </V1Layers>
  );
}

const PARTS = Object.freeze([
  { id: "head", title: "Голова", Icon: Skull },
  { id: "body", title: "Тело", Icon: User },
]);

/**
 * Попадания: голова и тело. У части без звука — штатный удар игры; ▶ у неё молчит (слушать нечего, звук — в игре).
 * `actions`: `{ open(id|null), listen(id), files(id, files), choose(id, preset?), trim, fit, fx, resetFx, revert(id), resetAll }`.
 */
export function HitSoundsV1({
  open,
  hits,
  presets,
  states,
  asset,
  budget,
  combat,
  need,
  importing,
  importNotes,
  actions,
}) {
  useTr();
  const [fileInput, pick] = useFilePick(actions.files);
  const changed = PARTS.filter((item) => hits[item.id]).length;
  const design = hits[open] || null;
  const heard = hitSoundSeconds(design, asset, budget?.maxSeconds || 0.9);
  const tooShort = heard !== null && heard < HIT_SOUND_SHORT_SECONDS;
  return (
    <V1Layers
      title={tr("Звуки попаданий")}
      open={open}
      onOpenChange={actions.open}
      footer={<V1ResetBar changed={changed} onResetAll={actions.resetAll} />}
    >
      {fileInput}
      {PARTS.map(({ id, title, Icon }) => {
        const own = hits[id] || null;
        const choice = own ? soundChoice(own) : "off";
        const marks = stateMarks(
          states[id] === "off" ? "original" : states[id],
        );
        const items = [
          {
            id: "off",
            label: tr("Штатный удар"),
            icon: <Waveform aria-hidden="true" />,
          },
          ...(choice === "file"
            ? [
                {
                  id: "file",
                  label: tr("Ваш файл"),
                  title: own.source.assetName,
                  icon: <UploadSimple aria-hidden="true" />,
                },
              ]
            : []),
          ...(presets[id] || []).map(presetItem),
        ];
        return (
          <V1Row
            key={id}
            id={id}
            title={tr(title)}
            meta={own ? soundMeta(own, tr("Штатный удар")) : tr("Штатный удар")}
            thumb={<Icon aria-hidden="true" />}
            tag={marks.tag}
            changed={marks.changed}
            tools={
              <RowTools
                name={tr(title)}
                canListen={Boolean(own)}
                canReplace={!importing}
                onListen={() => actions.listen(id)}
                onReplace={() => pick(id)}
              />
            }
            menu={{ onReset: own ? () => actions.revert(id) : null }}
          >
            {open === id ? (
              <>
                <V1Gallery
                  label={tr("Звук")}
                  own={{
                    label: tr("Свой звук"),
                    disabled: importing,
                    onClick: () => pick(id),
                  }}
                  items={items}
                  value={choice}
                  onChange={(next) =>
                    actions.choose(
                      next,
                      (presets[id] || []).find((item) => item.id === next),
                    )
                  }
                />
                {importing ? (
                  <p className="snd-kit-hint">{tr("Читаем файл…")}</p>
                ) : null}
                {choice === "file" ? (
                  <OwnFile
                    design={own}
                    asset={asset}
                    guideSeconds={budget?.maxSeconds || 0.9}
                    need={need}
                    onTrim={actions.trim}
                    onFit={actions.fit}
                  />
                ) : null}
                {importNotes.map((note) => (
                  <p key={note} className="snd-kit-hint">
                    {note}
                  </p>
                ))}
                {own && combat && !combat.heard ? (
                  <CombatHint combat={combat} part={id} />
                ) : null}
                {tooShort && !combat ? <ShortHint /> : null}
                <V1Fine count={TONE_KNOBS}>
                  <ToneSection
                    fx={own?.fx}
                    normalizeLocked={!own}
                    onChange={actions.fx}
                    onReset={actions.resetFx}
                  />
                </V1Fine>
              </>
            ) : (
              CLOSED_ROW
            )}
          </V1Row>
        );
      })}
    </V1Layers>
  );
}

/* Вторая строка группы окружения: сдвинутые каналы («Двигатели −8 дБ»), без сдвигов — «как в игре». */
function groupMeta(channels, levels) {
  const moved = channels.filter((channel) => levels[channel.id]);
  if (!moved.length) return tr("как в игре");
  return moved
    .map(
      (channel) => `${tr(channel.title)} ${mixLevelText(levels[channel.id])}`,
    )
    .join(" · ");
}

/**
 * Окружение: строка — группа каналов; раскрыта — каналы плитками (щелчок берёт канал) и громкость взятого.
 * «Всё сразу» — готовые настройки окружения. `actions`: `{ open(id|null), channel(id), level(id, value), toggle(id), preset(preset), groupReset(group), resetAll }`.
 */
export function MixSoundsV1({ open, levels, channel, presetId, actions }) {
  useTr();
  const moved = SOUND_MIX_CHANNELS.filter((item) => levels[item.id]).length;
  return (
    <V1Layers
      title={tr("Окружение")}
      open={open}
      onOpenChange={actions.open}
      footer={<V1ResetBar changed={moved} onResetAll={actions.resetAll} />}
    >
      <V1AllAtOnce
        summary={tr("Готовая настройка всего окружения")}
        applied={Boolean(presetId)}
      >
        <V1Gallery
          items={SOUND_MIX_PRESETS.map((preset) => ({
            id: preset.id,
            label: tr(preset.title),
            title: tr(preset.hint),
            icon: <Waveform aria-hidden="true" />,
          }))}
          value={presetId || ""}
          onChange={(id) =>
            actions.preset(SOUND_MIX_PRESETS.find((item) => item.id === id))
          }
        />
      </V1AllAtOnce>
      <V1Divider />
      {SOUND_MIX_GROUPS.map((group) => {
        const channels = SOUND_MIX_CHANNELS.filter(
          (item) => item.group === group.id,
        );
        const taken =
          channels.find((item) => item.id === channel) || channels[0];
        const level = levels[taken.id] || 0;
        const changed = channels.some((item) => levels[item.id]);
        const GroupIcon = MIX_ICONS[channels[0]?.id] || Waveform;
        return (
          <V1Row
            key={group.id}
            id={group.id}
            title={tr(group.title)}
            meta={groupMeta(channels, levels)}
            thumb={<GroupIcon aria-hidden="true" />}
            changed={changed}
            menu={{
              onReset: changed ? () => actions.groupReset(group.id) : null,
            }}
          >
            {open === group.id ? (
              <>
                <V1Gallery
                  label={tr("Каналы")}
                  items={channels.map((item) => {
                    const Icon = MIX_ICONS[item.id] || Waveform;
                    return {
                      id: item.id,
                      label: tr(item.title),
                      title: tr(item.note),
                      icon: <Icon aria-hidden="true" />,
                      badge: levels[item.id]
                        ? mixLevelText(levels[item.id])
                        : null,
                    };
                  })}
                  value={taken.id}
                  onChange={actions.channel}
                />
                <MixSlider
                  channel={taken}
                  level={level}
                  onChange={actions.level}
                  className="snd-mix-detail-slider"
                  label={tr("Громкость «{0}»").replace("{0}", tr(taken.title))}
                />
                <div className="snd-v1-all">
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<SpeakerLow aria-hidden="true" />}
                    onClick={() => actions.toggle(taken.id)}
                  >
                    {level === SOUND_MIX_OFF ? tr("Включить") : tr("Выключить")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<ArrowCounterClockwise aria-hidden="true" />}
                    disabled={!level}
                    onClick={() => actions.level(taken.id, 0)}
                  >
                    {tr("Как в игре")}
                  </Button>
                </div>
              </>
            ) : (
              CLOSED_ROW
            )}
          </V1Row>
        );
      })}
    </V1Layers>
  );
}
