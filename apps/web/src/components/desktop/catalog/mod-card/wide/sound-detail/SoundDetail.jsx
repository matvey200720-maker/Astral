import "./sound-detail.css";
import { useCallback, useMemo, useRef, useState } from "react";
import { useSoundPlayer } from "../../../../../../hooks/useSoundPlayer.js";
import { packBrowseCopy } from "../../../../../../features/catalog/pack-browse-copy.js";
import { soundGroups } from "../../../../../../features/catalog/sound-detail.js";
import { tr, useTr } from "../../../../../../locales/ui.js";
import SegmentedControl from "../../../../../ui/SegmentedControl.jsx";
import SoundShowcase from "./SoundShowcase.jsx";

/*
 * Открытая карточка звуков (владелец 13.12.2026, вариант «витрина с лентой»). Выбранный ствол показан крупно (картинка, имя, волна), все
 * звуки пака перечислены по стволам лентой, виды оружия — чипами; нажатие на ствол переключает и играет его. Разметка — `SoundShowcase.jsx`.
 * Проигрыватель и ключ дорожки (адрес файла) общие с волной, поэтому играет всегда один звук и волна показывает его ход.
 *
 * `media` — галерея остальных кадров мода (ролик, фото): она встаёт на место витрины по переключателю, `mediaKind` — подпись переключателя.
 */

export default function SoundDetail({
  entries,
  scope,
  language,
  media = null,
  mediaKind = "",
}) {
  useTr();
  const groups = useMemo(() => soundGroups(entries), [entries]);
  const order = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  /* Первым выбран эталонный ствол — тот же звук, что играет плитка этого пака в каталоге. */
  const [selectedKey, setSelectedKey] = useState(
    () => soundGroups(entries)[0]?.items[0]?.key || "",
  );
  const [pane, setPane] = useState("sounds");
  const { playing, play } = useSoundPlayer(scope);
  const selected = order.find((entry) => entry.key === selectedKey) || order[0];

  const now = useRef({ key: "", playing: null });
  now.current = { key: selected?.key, playing };
  const pick = useCallback(
    (entry) => {
      const same = now.current.key === entry.key;
      setSelectedKey(entry.key);
      /* Тот же файл уже звучит у соседнего ствола (общий банк игры): меняется только выбор, звук не прерывается. */
      if (!same && now.current.playing === entry.url) return;
      play(
        entry.url,
        entry.url,
        entry.burst ? { burst: entry.burst } : undefined,
      ).catch(() => {});
    },
    [play],
  );

  const words = packBrowseCopy(language);
  const weapons = new Set(
    entries.map((entry) => entry.weapon?.id).filter(Boolean),
  ).size;
  const count = [
    words.sounds(entries.length),
    weapons ? words.weapons(weapons) : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const onKeyDown = (event) => {
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[
      event.key
    ];
    if (
      !step ||
      order.length < 2 ||
      event.target?.closest?.(".ui-segmented, .ui-chips")
    )
      return;
    event.preventDefault();
    const at = order.indexOf(selected);
    pick(order[(at + step + order.length) % order.length]);
  };

  if (!selected) return null;
  return (
    <div className="sd-root">
      {media ? (
        <SegmentedControl
          size="sm"
          className="sd-switch"
          label={tr("Звуки пака")}
          value={pane}
          onChange={setPane}
          options={[
            { value: "sounds", label: tr("Звуки") },
            { value: "media", label: tr(mediaKind) },
          ]}
        />
      ) : null}
      {media && pane === "media" ? (
        media
      ) : (
        <div
          className="sd"
          data-single={order.length === 1 || undefined}
          role="group"
          aria-label={tr("Звуки пака")}
          onKeyDown={onKeyDown}
        >
          <SoundShowcase
            groups={groups}
            order={order}
            selected={selected}
            sounding={playing === selected.url}
            scope={scope}
            count={count}
            onPick={pick}
            onSelect={setSelectedKey}
          />
        </div>
      )}
    </div>
  );
}
