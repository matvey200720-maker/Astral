/*
 * Окно ожидания переноса доступа, когда браузер не открылся (17.12.2026, тикет: в Windows нет браузера по умолчанию):
 * адрес лежит в окне, «Скопировать адрес» кладёт его в буфер, окно остаётся, пока сервер не вернёт доступ или человек не
 * отменит. Грузится по вызову (`import()` в `guard.js`): тексты на шести языках нужны только в этом случае, а потолок
 * исходников старта главного процесса (`main-startup-imports`) перебирался и пятью килобайтами. В файле только
 * `\u00A0`-escape, не сам символ (как в `messages.js`).
 */
const TEXT = {
  ru: {
    body: "Браузер не открылся: в Windows, возможно, не выбран браузер по умолчанию. Скопируйте адрес ниже и откройте его в любом браузере, войдите через Discord и нажмите «Перенести сюда». Это окно закроется само, и Astral запустится.",
    copy: "Скопировать адрес",
  },
  uk: {
    body: "Браузер не відкрився: у Windows, можливо, не вибрано браузер за замовчуванням. Скопіюйте адресу нижче й відкрийте її в будь-якому браузері, увійдіть через Discord і натисніть «Перенести сюди». Це вікно закриється саме, і Astral запуститься.",
    copy: "Скопіювати адресу",
  },
  en: {
    body: "The browser didn’t open: Windows may have no default browser set. Copy the address below, open it in any browser, sign in with Discord and press “Move here”. This window will close by itself and Astral will start.",
    copy: "Copy address",
  },
  de: {
    body: "Der Browser hat sich nicht geöffnet: In Windows ist vielleicht kein Standardbrowser festgelegt. Kopiere die Adresse unten, öffne sie in einem beliebigen Browser, melde dich mit Discord an und klicke auf „Hierher übertragen“. Dieses Fenster schließt sich von selbst, und Astral startet.",
    copy: "Adresse kopieren",
  },
  pl: {
    body: "Przeglądarka się nie otworzyła: w Windows może nie być wybranej przeglądarki domyślnej. Skopiuj adres poniżej, otwórz go w dowolnej przeglądarce, zaloguj się przez Discord i kliknij „Przenieś tutaj”. To okno zamknie się samo, a Astral się uruchomi.",
    copy: "Skopiuj adres",
  },
  fr: {
    body: "Le navigateur ne s’est pas ouvert\u00a0: Windows n’a peut-être pas de navigateur par défaut. Copiez l’adresse ci-dessous, ouvrez-la dans n’importe quel navigateur, connectez-vous avec Discord et cliquez sur «\u00a0Transférer ici\u00a0». Cette fenêtre se fermera d’elle-même et Astral démarrera.",
    copy: "Copier l’adresse",
  },
};

/** Тексты окна на языке человека; незнакомый язык — английский, как в `betaText`. */
export const moveManualText = (language) => TEXT[language] || TEXT.en;

/** Окно с адресом: «Скопировать адрес» (0) кладёт адрес в буфер и показывает окно снова; иной ответ или сигнал — выход. */
export async function showMoveWaitWithAddress({
  wait,
  language,
  address,
  signal,
  showDialog,
  copy,
  copyFailed,
}) {
  const text = moveManualText(language);
  for (;;) {
    const choice = await showDialog({
      type: "info",
      title: wait.title,
      message: text.body,
      detail: address,
      buttons: [text.copy, wait.cancel],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
      signal,
    });
    if (choice !== 0 || signal.aborted) return choice;
    try {
      copy(address);
    } catch (error) {
      copyFailed(error);
    }
  }
}
