import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  RailBadge,
  RailTip,
} from "../../components/desktop/navigation/rail-glyphs.jsx";
import { useTr } from "../../locales/ui.js";

// Кнопка «Подарок дня» в левой рейке, прямо над корзиной (владелец 19.11.2026): красный подарок с золотой лентой, не в цвет
// остальных значков, число дня в углу и подсказка справа, как у соседних кнопок. Из шапки окна кнопки больше нет. `state`:
// waiting (ждёт — число дня), ready (задание выполнено — число дня), claimed (сегодня забран — без значка в углу), offline (нет сети —
// приглушена, без числа), signedout (откроет календарь с приглашением войти), null (ответа ещё нет). Вне декабря календаря
// нет, и кнопку не рисует сам `SeasonLayer`.
//
// Кнопка — прямой потомок группы `.sidebar-account` рейки, иначе на неё не лягут правила рейки (размер, наведение, подсказка).
// Раскладка рейки не сдвигается: нижняя группа прижата к низу окна и растёт вверх, верхний столбец стоит сам по себе.
const RED = "#d23b46";
const RED_DARK = "#8f2530";
const GOLD = "#f2c46d";

function RailGiftGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="xmas-rail-glyph"
      aria-hidden="true"
      focusable="false"
      strokeLinejoin="round"
    >
      <rect
        x="3.5"
        y="10.5"
        width="17"
        height="10.5"
        rx="1.8"
        fill={RED}
        stroke={RED_DARK}
        strokeWidth="1"
      />
      <rect
        x="2.5"
        y="7.2"
        width="19"
        height="4.4"
        rx="1.5"
        fill="#e5525c"
        stroke={RED_DARK}
        strokeWidth="1"
      />
      <rect x="10.6" y="7.2" width="2.8" height="13.8" fill={GOLD} />
      <path
        d="M12 7.2 C9.4 2.2 5 3.6 6.6 6.2 C7.8 7.6 10.4 7.4 12 7.2 Z"
        fill={GOLD}
        stroke="#b88a2e"
        strokeWidth=".7"
      />
      <path
        d="M12 7.2 C14.6 2.2 19 3.6 17.4 6.2 C16.2 7.6 13.6 7.4 12 7.2 Z"
        fill={GOLD}
        stroke="#b88a2e"
        strokeWidth=".7"
      />
      <path
        d="M5.4 13 H8.6"
        stroke="#ffffff"
        strokeOpacity=".5"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

// Группа кнопок рейки внизу: ждёт, пока рейка появится в окне (при онбординге её нет).
function useAccount() {
  const [account, setAccount] = useState(() =>
    document.querySelector(".sidebar-account"),
  );
  useEffect(() => {
    if (account?.isConnected) return undefined;
    const find = () => {
      const found = document.querySelector(".sidebar-account");
      if (found) setAccount(found);
    };
    find();
    const watcher = new MutationObserver(find);
    watcher.observe(document.body, { childList: true, subtree: true });
    return () => watcher.disconnect();
  }, [account]);
  return account;
}

export default function GiftButton({ state, today, open = false, onOpen }) {
  const tr = useTr();
  const account = useAccount();
  const ref = useRef(null);
  const hints = {
    waiting: tr("Открытка на {0} декабря ждёт").replace("{0}", today),
    ready: tr("Задание выполнено — заберите подарок"),
    claimed: tr("Сегодняшний подарок уже забран"),
    offline: tr("Нет связи с облаком"),
    signedout: tr("Войдите, чтобы забирать подарки"),
  };
  const hint = hints[state] ?? tr("Подарок дня");

  // Портал кладёт кнопку в конец группы; её место — прямо над «Витриной недели» (05.12.2026), а без неё — над корзиной.
  useLayoutEffect(() => {
    const node = ref.current;
    const below =
      account?.querySelector(".sidebar-weekly-button") ??
      account?.querySelector(".sidebar-cart-button");
    if (node && below && node.nextElementSibling !== below)
      account.insertBefore(node, below);
  });

  if (!account) return null;
  return createPortal(
    <button
      type="button"
      ref={ref}
      className={`xmas-gift${open ? " active" : ""}`}
      data-state={state ?? "idle"}
      aria-label={`${tr("Подарок дня")}: ${hint}`}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={onOpen}
    >
      <span className="xmas-gift-glow" aria-hidden="true" />
      <RailGiftGlyph />
      {(state === "waiting" || state === "ready") && (
        <RailBadge count={today} className="is-xmas" />
      )}
      <RailTip label={tr("Подарок дня")} note={hint} />
    </button>,
    account,
  );
}
