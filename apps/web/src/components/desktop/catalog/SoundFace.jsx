import { useSoundTrack } from "../../../hooks/useSoundPlayer.js";
import { tr, useTr } from "../../../locales/ui.js";
import { FAMILY_LABELS } from "../../../features/catalog/sound-pack-profile.js";
import { weaponPicture } from "../../../features/catalog/sound-rows.js";
import SoundStrip from "../../ui/voice-strip/SoundStrip.jsx";
import { Pause, Play, SpeakerHigh } from "../../ui/icons.jsx";
import { soundCopy, soundLength } from "./ModSounds.jsx";

/*
 * Лицо плитки звукового мода (владелец 12.12.2026: «карточки звуков … сделать понятнее»). Плитка отвечает на три вопроса сразу:
 *  • что заменено — значки по видам ствола («Винтовки 4», «ПП 3») и, во второй раскладке, сами стволы пака;
 *  • как звучит — настоящая волна одного и того же ствола у всех паков (`soundPackProfile`: у карабина волны двух паков сравнимы),
 *    круглая кнопка слушать на самой волне; нажатие играет звук и не открывает карточку (как и прежняя полоска, `nested`);
 *  • чем отличается — длина звука из файла и слово «короче/дольше обычного», когда по каталогу есть с чем сравнить.
 * Две раскладки (`?qa-sound-card=a|b`): B (по умолчанию) — волна, подпись и стволы пака картинками (нажал на ствол — слышишь его выстрел);
 * A — паспорт: значки видов ствола, волна, подпись.
 * Данные — `features/catalog/sound-pack-profile.js`.
 */

const MAX_CHIPS = 3;
const MAX_GUNS = 5;
/* На узкой плитке (≲270 px) стволов три: на пяти картинка ствола скрывается под кнопкой. Что прятать, решает CSS. */
const NARROW_GUNS = 3;

/* Раскладка по адресу окна (`?qa-sound-card=a`): только для песочницы, в обычном окне — B. */
export const faceVariant = () => {
  if (typeof location === "undefined") return "b";
  const found = new URLSearchParams(location.search).get("qa-sound-card");
  return found === "a" ? found : "b";
};

const stop = (event) => {
  event.stopPropagation();
  event.preventDefault();
};

// Кнопка-диск слушать на волне: что нарисовано — по состоянию полоски (`data-state`), React при игре её не трогает.
function Disc() {
  return (
    <span className="sound-face-disc" aria-hidden="true">
      <Play weight="fill" className="is-idle" />
      <Pause weight="fill" className="is-live" />
    </span>
  );
}

// Знаки видов ствола: «Винтовки 4»; больше трёх видов — «+n».
function Chips({ families }) {
  const shown = families.slice(0, MAX_CHIPS);
  const rest = families.length - shown.length;
  return (
    <ul className="sound-face-chips">
      {shown.map(({ family, count }) => (
        <li key={family} data-family={family}>
          {tr(FAMILY_LABELS[family])}
          <b>{count}</b>
        </li>
      ))}
      {rest > 0 && <li className="is-more">{`+${rest}`}</li>}
    </ul>
  );
}

// Звук одной части пака по нажатию: свой столбик или ствол в раскладках B и C; играет как полоска (очередью выстрелов).
function PartPlay({ part, label, className, style, children }) {
  const { state, toggle } = useSoundTrack(undefined, part.url);
  const press = (event) => {
    stop(event);
    toggle(part.url, part.burst ? { burst: part.burst } : undefined).catch(() => {});
  };
  return (
    <span
      role="button"
      tabIndex={0}
      className={`sound-face-part ${className || ""}`}
      data-state={state}
      style={style}
      aria-pressed={state === "playing"}
      aria-label={`${state === "playing" ? tr("Пауза") : tr("Слушать")}: ${label}`}
      title={label}
      onClick={press}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") press(event);
      }}
    >
      {children}
    </span>
  );
}

const gunName = (gun) => (gun ? tr(gun.name) || gun.catalog : "");
const partLabel = (part) => part.row.weapons.map(gunName).filter(Boolean).join(", ") || part.mod.name;

function Caption({ profile, language }) {
  const { signature, tail } = profile;
  const copy = soundCopy(language);
  return (
    <p className="sound-face-caption">
      <span className="sound-face-gun">{partLabel(signature)}</span>
      {tail.seconds > 0 && <span className="sound-face-length">{soundLength(tail.seconds, language, copy)}</span>}
      {tail.versus && <em data-versus={tail.versus}>{tail.versus === "short" ? tr("короче обычного") : tr("дольше обычного")}</em>}
    </p>
  );
}

function Wave({ sound }) {
  return <SoundStrip source={sound.url} burst={sound.burst} label={sound.label} size="face" nested lead={<Disc />} />;
}

function GunTiles({ profile }) {
  const parts = profile.parts.slice(0, MAX_GUNS);
  const rest = profile.parts.length - parts.length;
  const narrowRest = profile.parts.length - Math.min(parts.length, NARROW_GUNS);
  return (
    <ul className="sound-face-guns">
      {parts.map((part, index) => {
        const gun = part.row.weapons[0];
        const picture = weaponPicture(gun);
        return (
          <li key={part.id} className={index >= NARROW_GUNS ? "is-extra" : undefined}>
            <PartPlay part={part} label={partLabel(part)} className="is-gun">
              {picture ? <img src={picture} alt="" draggable="false" loading="lazy" /> : <SpeakerHigh weight="fill" />}
              <span className="sound-face-gun-play" aria-hidden="true">
                <Play weight="fill" className="is-idle" />
                <Pause weight="fill" className="is-live" />
              </span>
            </PartPlay>
          </li>
        );
      })}
      {rest > 0 && <li className="is-more is-wide-count">{`+${rest}`}</li>}
      {narrowRest > 0 && <li className="is-more is-narrow-count">{`+${narrowRest}`}</li>}
    </ul>
  );
}

export default function SoundFace({ sound, language = "ru", variant = "b" }) {
  useTr();
  const { profile } = sound;
  return (
    <span className="sound-face" data-variant={variant}>
      {variant === "a" && (
        <>
          <Chips families={profile.families} />
          <Wave sound={sound} />
          <Caption profile={profile} language={language} />
        </>
      )}
      {variant === "b" && (
        <>
          <Wave sound={sound} />
          <Caption profile={profile} language={language} />
          <GunTiles profile={profile} />
        </>
      )}
    </span>
  );
}
