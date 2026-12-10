import SoundStrip from "../../ui/voice-strip/SoundStrip.jsx";

/*
 * Полоска голоса на месте обложки карточки звукового мода (плитка каталога, лента «Подборка модов», 05.12.2026). Карточка — сама кнопка,
 * поэтому полоска в ней — элемент с ролью кнопки (`nested`): нажатие на волну играет звук и не открывает мод, нажатие мимо волны — открывает.
 * `sound` — `cardSoundOf` (`features/catalog/card-sound.js`). Пики читаются, когда карточка показалась на экране.
 */
export default function CardSound({ sound, className = "" }) {
  return <SoundStrip source={sound.url} burst={sound.burst} label={sound.label} size="card" nested className={className} />;
}
