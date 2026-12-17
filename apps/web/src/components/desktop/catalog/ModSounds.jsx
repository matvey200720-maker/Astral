import { useState } from "react";
import { formatTimecode } from "../../../closed-part/part-15.js";
import SoundStrip from "../../ui/voice-strip/SoundStrip.jsx";
import { soundBurst } from "../../../features/catalog/sound-burst.js";

/*
 * Звуки мода под названием на его странице. Каждая дорожка — полоска голоса (`ui/voice-strip/`, владелец 05.12.2026): имя ствола, что за
 * звук, волна этого файла и длина. Нажал на полоску — звучит тут же, второе нажатие — пауза; звучит один звук на окно.
 */

// Слова дорожек: строка таблицы — по порядку полей.
const wordsOf = ([region, sound, play, stop, failed, seconds]) => ({ region, sound, play, stop, failed, seconds });

const WORDS = {
  ru: wordsOf(["Звуки мода", "Звук", "Послушать", "Остановить", "Звук не проигрался.", "с"]),
  uk: wordsOf(["Звуки моду", "Звук", "Послухати", "Зупинити", "Звук не відтворився.", "с"]),
  en: wordsOf(["Mod sounds", "Sound", "Play", "Stop", "The sound did not play.", "s"]),
  de: wordsOf(["Mod-Sounds", "Sound", "Anhören", "Stoppen", "Der Sound konnte nicht abgespielt werden.", "s"]),
  pl: wordsOf(["Dźwięki modu", "Dźwięk", "Posłuchaj", "Zatrzymaj", "Dźwięku nie udało się odtworzyć.", "s"]),
  fr: wordsOf(["Sons du mod", "Son", "Écouter", "Arrêter", "Le son n'a pas pu être lu.", "s"]),
};

// Поиск по имени языка обычным обращением к объекту: незнакомое имя даёт английские слова.
export const soundCopy = (language) => WORDS[language] ?? WORDS.en;

// Десятичная запятая только у русского, остальные языки пишут точку.
const ONE_DIGIT = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
const COMMA = new Intl.NumberFormat("ru-RU", ONE_DIGIT);
const DOT = new Intl.NumberFormat("en-US", ONE_DIGIT);

export const soundLength = (seconds, language, copy) =>
  seconds >= 10 ? formatTimecode(seconds) : `${(language === "ru" ? COMMA : DOT).format(Math.max(1, Math.round(seconds * 10)) / 10)} ${copy.seconds}`;

// Разделитель в подписи: пробелы, тире трёх видов, пробелы.
const DASH = /\s+[—–-]\s+/;

/** Дорожка: ствол крупно, что за звук — подписью, полоска голоса, длина (из записи мода или из самого файла, когда он прочитан). */
export function SoundTrack({ item, scope, burst, language, copy, onError }) {
  const [wave, setWave] = useState(null);
  const label = item.title || item.name || copy.sound;
  const [gun, ...rest] = label.split(DASH);
  const seconds = Number(item.duration) || wave?.duration || 0;
  const lead = (
    <span className="mod-sound-name">
      <span>{gun}</span>
      {rest.length > 0 && <small>{rest.join(" — ")}</small>}
    </span>
  );
  return (
    <SoundStrip source={item.url} scope={scope} burst={burst} label={label} className="mod-sound" lead={lead} onWave={setWave} onError={onError}>
      <span className="mod-sound-length">{seconds ? soundLength(seconds, language, copy) : ""}</span>
    </SoundStrip>
  );
}

// Годные звуки мода: только записи с непустым адресом.
const soundsOf = (mod) => (Array.isArray(mod?.audio) ? mod.audio.filter((one) => typeof one?.url === "string" && one.url !== "") : []);

export default function ModSounds({ mod, language = "ru", id }) {
  const [failed, setFailed] = useState(false);
  const sounds = soundsOf(mod);
  if (sounds.length === 0) return null;

  const copy = soundCopy(language);
  const scope = `mod-sounds:${mod?.id || mod?.name || ""}`;
  /* Звук с названным стволом («Карабинная винтовка — выстрел») играет очередью в темпе ствола (владелец, 16.11.2026); иначе — один выстрел. */
  const rows = sounds.map((one) => (
    <li key={one.url}>
      <SoundTrack
        item={one}
        scope={scope}
        burst={soundBurst({ title: one.title || one.name, weaponIds: mod?.domain?.sound?.weapons })}
        language={language}
        copy={copy}
        onError={() => setFailed(true)}
      />
    </li>
  ));
  const origins = [...new Set(sounds.map((one) => one.caption).filter(Boolean))].join(" · ");
  const titleId = id ? `${id}-title` : undefined;
  return (
    <section className="mod-detail-sounds" id={id} tabIndex={id ? -1 : undefined} aria-labelledby={titleId} aria-label={id ? undefined : copy.region}>
      {id && <h2 id={titleId}>{`${copy.region} · ${sounds.length}`}</h2>}
      <ol className="mod-sounds">{rows}</ol>
      {origins && <small title={origins}>{origins}</small>}
      {failed && <small role="alert">{copy.failed}</small>}
    </section>
  );
}
