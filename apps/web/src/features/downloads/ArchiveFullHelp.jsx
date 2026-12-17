import { useState } from "react";
import Button from "../../components/ui/Button.jsx";
import { GearSix } from "../../components/ui/icons.jsx";
import { tr, useUiLanguage } from "../../locales/ui.js";
import {
  ROOM_DEAD_MIN,
  parseRoomMark,
  roomSize,
} from "../../utils/installFailure.js";
import "./archive-full-help.css";

/*
 * Выход из отказа «архив игры заполнен» (разбор игрока 16.12.2026: окно говорило «не влезло», а что делать — нет). Читает метку `[astral-room …]` из текста
 * движка (`parseRoomMark`; поля `short`, `dead`, `mods` кладёт главный процесс, `update-room.js: roomMark`) и под словами отказа даёт две вещи:
 *  - мёртвое место в основе архива (`dead` не меньше `ROOM_DEAD_MIN`, Steam или OpenIV подменили update.rpf): кнопка «Сбросить GTA до стандартной», потому что
 *    снимать моды тут нечего — нехватка не от них; слова о ней уже в совете (`utils/installFailure.js`);
 *  - самые тяжёлые моды архива (`mods`, до пяти): имя, размер и «Снять» одним нажатием — тем же путём, что корзина библиотеки (очередь «Снять», `removeInstalled`
 *    оболочки). «Повторить» остаётся главным действием героя; снятое помечается «Снято».
 * Нет метки или нечего предложить — компонент молчит. Кусок грузится по запросу (`CatalogItems.jsx`): нужен только при этом отказе.
 *
 * @param {object} props
 * @param {string} props.detail текст отказа движка (с меткой)
 * @param {string[]} [props.installed] id модов, что стоят в игре: «Снять» есть только у них
 * @param {object[]} [props.queue] очередь «Загрузок»: идущее снятие показывается «Снимаю…»
 * @param {(id: string) => string} [props.nameOf] имя мода по id (из библиотеки); нет имени — id как есть
 * @param {(id: string, name: string) => void} [props.onRemove] поставить снятие мода в очередь
 * @param {() => void} [props.onOpenGameSettings] открыть «Настройки → Игра»
 */
export default function ArchiveFullHelp({
  detail,
  installed = [],
  queue = [],
  nameOf = () => "",
  onRemove = undefined,
  onOpenGameSettings = undefined,
}) {
  const language = useUiLanguage();
  const [asked, setAsked] = useState(() => new Set());
  const mark = parseRoomMark(detail);
  if (!mark) return null;

  const resetOffer = mark.dead >= ROOM_DEAD_MIN && onOpenGameSettings;
  /* Строка — только у мода, который есть в библиотеке и который можно снять; уже снятый после нажатия остаётся, помеченный «Снято». */
  const rows = onRemove
    ? mark.mods.filter(({ id }) => installed.includes(id) || asked.has(id))
    : [];
  if (!resetOffer && !rows.length) return null;

  const removing = (id) =>
    queue.some(
      (item) => item.operation === "remove" && item.id === id && !item.failed,
    );
  const remove = (id, name) => {
    setAsked((current) => new Set(current).add(id));
    onRemove(id, name);
  };

  return (
    <section className="archive-full-help">
      {resetOffer ? (
        <div className="archive-full-reset">
          <Button
            variant="secondary"
            size="sm"
            icon={<GearSix aria-hidden="true" />}
            onClick={onOpenGameSettings}
          >
            {tr("Сбросить GTA до стандартной")}
          </Button>
        </div>
      ) : null}
      {rows.length ? (
        <>
          <p>{tr("Самое тяжёлое в архиве игры, убрать можно по одному:")}</p>
          <ul aria-label={tr("Самые тяжёлые моды в архиве игры")}>
            {rows.map(({ id, mb }) => {
              const name = nameOf(id) || id;
              const gone = asked.has(id) && !installed.includes(id);
              return (
                <li key={id} data-mod-id={id}>
                  <span className="archive-full-name" title={name}>
                    {name}
                  </span>
                  <span className="archive-full-size">
                    {roomSize(mb, language)}
                  </span>
                  {gone ? (
                    <span className="archive-full-gone" role="status">
                      {tr("Снято")}
                    </span>
                  ) : removing(id) ? (
                    <Button variant="ghost" size="sm" disabled>
                      {tr("Снимаю…")}
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={tr("Снять из игры: {name}").replace(
                        "{name}",
                        () => name,
                      )}
                      onClick={() => remove(id, name)}
                    >
                      {tr("Снять")}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </section>
  );
}
