import { useEffect, useRef, useState } from "react";
import KeyHints from "../../../components/ui/KeyHints.jsx";
import useEditorRoom from "../../../components/ui/useEditorRoom.js";
import { tr, useTr } from "../../../locales/ui.js";
import ArenaModStage from "../../workshop/arena-editor/ArenaModStage.jsx";
import { cameraGuide } from "../../workshop/model-stage/stage-camera.js";
import { useArenaPreviewHall } from "./arena-preview-hall.js";

/*
 * Предпросмотр арены автора (WP1, 26.11.2026): зал арены части — её модели и листы поверх зала игры игрока — тем же кадром и тем же полётом, что в редакторе арены мода
 * (`ArenaModStage`), только для просмотра: листы не выбираются и не правятся, в игру ничего не пишется. Правая кнопка мыши (или W A S D над кадром) — полёт по залу.
 *
 * Загрузка в две стадии. Пока Desktop собирает зал (первый раз — минуты, `arena-preview-hall.js`), этот вид ничего не рисует, а окно (`PreviewWindow`) держит фото части и
 * подпись; предела ожидания у вида нет — окно ждёт слова самого вида. Зал пришёл — `onReady`, окно проявляет кадр, а загрузку сцены и листов дальше показывает сам кадр
 * (`ModelStage`: карточка загрузки, процент, `useStageBusy`). Зала не будет — `onFail(слова)`: фото остаётся, поверх него — причина, ничего нарисованного вместо зала нет.
 *
 * Esc: окно ловит его раньше камеры и закрылось бы сразу, поэтому вид регистрирует у окна стража (`registerEscape`): в полёте первый Esc выводит из полёта, второй закрывает окно.
 * Источник листов один на окно: ставит и снимает его загрузчик зала (`arena-preview-hall.js`). Пока вид открыт, окно «в комнате редактора» (`useEditorRoom`): печь обложек не печёт
 * невидимое (иначе её кадры читали бы листы через чужой источник), прогрев и фон стоят — как в любом редакторе с кадром.
 */

/** Слова причины отказа (подписи берутся при показе: до смены языка модульные строки были бы русскими). */
export function hallRefusalText({ reason, detail }) {
  switch (reason) {
    case "unsupported":
      return tr("Зал арены собирает Astral Desktop — в браузере предпросмотра арены нет");
    case "package":
      return tr("Каталог не отдал пакет этой арены — зал показать нечем");
    case "server":
      return tr("По файлам арены не видно, для какого сервера она сделана — зал показать нечем");
    case "game":
      return tr("Зал этой арены строится из файлов вашей игры — подключите GTA V, и предпросмотр откроется");
    /* Игра подключена, но зал строится из её файлов, а они не читаются: причина словами, без путей и текстов движка (они — в журнале окна). */
    case "archives":
      return tr("GTA V подключена, но в папке игры нет файлов, из которых строится зал арены — проверьте установку игры");
    case "keys":
      return tr("GTA V подключена, но не удалось подготовить ключи для чтения её файлов, поэтому зал арены не собрался");
    case "read":
      return tr("GTA V подключена, но её файлы не удалось прочитать, поэтому зал арены не собрался");
    case "large":
      return tr("Файлы арены слишком большие, чтобы собрать из них зал для предпросмотра");
    case "empty":
      return tr("У этой арены нет зала, который можно показать");
    default:
      return tr("Не удалось собрать зал арены: {0}").replace("{0}", detail || tr("причина неизвестна"));
  }
}

export default function ArenaView({ data, onReady = null, onFail = null, registerEscape = null }) {
  useTr();
  useEditorRoom();
  const hall = useArenaPreviewHall(data.part);
  const stageRef = useRef(null);
  const [mode, setMode] = useState("inside");

  /* Страж Esc: в полёте нажатие забирается и выводит из полёта; вне полёта — окну (оно закроется). */
  useEffect(
    () =>
      registerEscape?.(() => {
        const stage = stageRef.current;
        if (stage?.mode !== "fly") return false;
        stage.toggleFly();
        return true;
      }),
    [registerEscape],
  );

  const { status } = hall;
  useEffect(() => {
    if (status === "ready") onReady?.();
    else if (status === "refused") onFail?.(hallRefusalText(hall));
    // Окну говорим один раз на смену состояния: подпись причины от неё же и зависит.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  if (status !== "ready") return null;
  const items = [
    ...cameraGuide(mode, { fly: true }),
    mode === "fly" ? { keys: "Esc", text: tr("выйти из полёта") } : { keys: "Esc", text: tr("закрыть") },
  ];
  return (
    <div className="pv-arena">
      <ArenaModStage mod={null} hall={hall.hall} stageRef={stageRef} onCamera={setMode} />
      <KeyHints items={items} />
    </div>
  );
}
