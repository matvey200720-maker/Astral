import { betaText } from "./messages.js";

/*
 * Медленный ответ сервера при запуске (тикет 0114, 17.12.2026: игрок за VPN, «прогруз ~30 с до сайта»; проверка
 * доступа уходила в «нет сети» через 7 с). Два места, оба по вызову (`import()` в `guard.js`): потолок исходников старта
 * главного процесса (`main-startup-imports`) держит только то, что нужно всегда.
 *  — `showCheckingNotice`: пока запрос к серверу затянулся, а окна лаунчера ещё нет, человеку честно говорят, что идёт
 *    проверка и связь медленная; окно закрывает итог запроса (сигнал);
 *  — `slowDetail`: строка в окне «Нужен интернет», когда сервер не пропал, а не успел ответить.
 * Неразрывный пробел во французском — только escape, не сам символ (как в `messages.js`).
 */
const TEXT = {
  ru: {
    title: "Проверяем доступ",
    body: "Соединение с сервером медленное, поэтому проверка идёт дольше обычного. Подождите: окно закроется само, как только сервер ответит.",
    wait: "Подождать",
    detail:
      "Сервер отвечает медленно. Если включён VPN — выключите его на время запуска или нажмите «Повторить».",
  },
  uk: {
    title: "Перевіряємо доступ",
    body: "З’єднання із сервером повільне, тому перевірка триває довше, ніж зазвичай. Зачекайте: вікно закриється саме, щойно сервер відповість.",
    wait: "Зачекати",
    detail:
      "Сервер відповідає повільно. Якщо ввімкнено VPN — вимкніть його на час запуску або натисніть «Повторити».",
  },
  en: {
    title: "Checking access",
    body: "The connection to the server is slow, so the check is taking longer than usual. Please wait: this window will close by itself as soon as the server answers.",
    wait: "Keep waiting",
    detail:
      "The server is responding slowly. If a VPN is on, turn it off while the launcher starts, or press “Retry”.",
  },
  de: {
    title: "Zugang wird geprüft",
    body: "Die Verbindung zum Server ist langsam, deshalb dauert die Prüfung länger als sonst. Bitte warte: Dieses Fenster schließt sich von selbst, sobald der Server antwortet.",
    wait: "Weiter warten",
    detail:
      "Der Server antwortet langsam. Wenn ein VPN aktiv ist, schalte es für den Start aus oder klicke auf „Erneut versuchen“.",
  },
  pl: {
    title: "Sprawdzamy dostęp",
    body: "Połączenie z serwerem jest wolne, dlatego sprawdzanie trwa dłużej niż zwykle. Poczekaj: to okno zamknie się samo, gdy tylko serwer odpowie.",
    wait: "Poczekaj",
    detail:
      "Serwer odpowiada wolno. Jeśli masz włączony VPN, wyłącz go na czas uruchomienia albo naciśnij „Spróbuj ponownie”.",
  },
  fr: {
    title: "Vérification de l’accès",
    body: "La connexion au serveur est lente, la vérification prend donc plus de temps que d’habitude. Patientez\u00a0: cette fenêtre se fermera d’elle-même dès que le serveur répondra.",
    wait: "Patienter",
    detail:
      "Le serveur répond lentement. Si un VPN est activé, désactivez-le le temps du démarrage ou cliquez sur «\u00a0Réessayer\u00a0».",
  },
};

/** Тексты на языке человека; незнакомый язык — английский, как в `betaText`. */
export const slowLinkText = (language) => TEXT[language] || TEXT.en;

/** Строка для окна «Нужен интернет», когда сервер ответил слишком медленно, а не пропал. */
export const slowDetail = (language) => slowLinkText(language).detail;

/**
 * Окно «проверяем доступ, связь медленная». «Подождать», Esc и закрытие — ждать дальше; «Выйти» закрывает лаунчер.
 * Итог запроса закрывает окно сигналом; если итог пришёл раньше, чем загрузился этот файл, окно не показывается.
 */
export async function showCheckingNotice({
  language,
  signal,
  showDialog,
  quit,
}) {
  if (signal.aborted) return;
  const text = slowLinkText(language);
  const choice = await showDialog({
    type: "info",
    title: text.title,
    message: text.body,
    buttons: [text.wait, betaText(language, "quit")],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
    signal,
  });
  if (choice === 1 && !signal.aborted) quit();
}
