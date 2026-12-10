import "./seasonal.css";
import "./winter.css";
import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { useEditorRoomOpen } from "../../components/ui/useEditorRoom.js";
import { communityLinks } from "../../components/desktop/desktopShellDefaults.js";
import { openLink } from "../../components/desktop/settings/open-link.js";
import {
  closeCalendar,
  giftState,
  loadAdvent,
  openCalendar,
  useAdvent,
} from "./advent-store.js";
import Garland from "./Garland.jsx";
import GiftButton from "./GiftButton.jsx";
import SeasonDecor from "./SeasonDecor.jsx";
import { useSeasonEvents } from "./season-events.js";
import { SeasonProvider } from "./season-context.js";
import { useSeason } from "./season.js";

const AdventDialog = lazy(() => import("./AdventDialog.jsx"));

// Гирлянда висит под шапкой на всю ширину окна и не ловит клики. В редакторах мастерской её нет: там работают.
function WindowGarland() {
  const editing = useEditorRoomOpen();
  if (editing) return null;
  const host =
    document.querySelector("[data-desktop-overlay-host]") || document.body;
  return createPortal(<Garland className="xmas-garland-window" />, host);
}

// Есть ли связь у окна: календарь спрашивается заново, когда она вернулась.
const listenOnline = (notify) => {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
};

// Всё, что праздник кладёт в окно, одним ленивым куском: кнопка подарка в левой рейке, гирлянда над страницей и окно календаря.
// От оболочки нужны переход (`onNavigate`) и установка мода каталога (`onInstall`, её `installOnce`: приз-ганпак ставится так
// же, как мод каталога; `findMod` отдаёт мод из каталога окна, чтобы поставить его ровно тем же путём, что карточка);
// вошёл ли человек, отвечает главный процесс («Sign in …» — не вошёл), день и подарки — сервер.
export default function SeasonLayer({ onNavigate, onInstall, findMod }) {
  const online = useSyncExternalStore(
    listenOnline,
    () => navigator.onLine,
    () => true,
  );
  const season = useSeason();
  const navigate = useRef(onNavigate);
  navigate.current = onNavigate;
  const install = useRef(onInstall);
  install.current = onInstall;
  const find = useRef(findMod);
  find.current = findMod;
  const actions = useMemo(
    () => ({
      installMod: (mod) => install.current?.(mod),
      findMod: (id) => find.current?.(id) || null,
      // Кнопка открытки: закрыть календарь и открыть место задания — страницу оболочки или Discord.
      goTo: (place) => {
        closeCalendar();
        if (place.page === "discord") openLink(communityLinks.discord);
        else navigate.current?.(place.page, place.group);
      },
    }),
    [],
  );
  const advent = useAdvent();
  const calendar = season.calendarOn;
  useSeasonEvents(calendar);

  useEffect(() => {
    if (calendar)
      void loadAdvent({
        signedIn: true,
        force: online && advent.status === "offline",
      });
    // Ответ повторно спрашиваем, когда пропала и вернулась связь; прочие перерисовки его не трогают.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calendar, online]);

  // Вернулся в окно (в том числе после ночи): прежний ответ старше пяти минут — спросим заново.
  useEffect(() => {
    if (!calendar) return undefined;
    const wake = () => {
      if (document.visibilityState !== "hidden")
        void loadAdvent({ signedIn: true });
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    return () => {
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
    };
  }, [calendar]);

  // Сезон ушёл или календарь выключили — окно календаря закрывается вместе с ним.
  useEffect(() => {
    if (!calendar) closeCalendar();
  }, [calendar]);

  return (
    <SeasonProvider value={actions}>
      {calendar && (
        <GiftButton
          state={giftState(advent)}
          today={advent.data?.today}
          open={advent.open}
          onOpen={openCalendar}
        />
      )}
      {season.on && season.garland && <WindowGarland />}
      {season.decor && <SeasonDecor />}
      {calendar && advent.open && (
        <Suspense fallback={null}>
          <AdventDialog />
        </Suspense>
      )}
    </SeasonProvider>
  );
}
