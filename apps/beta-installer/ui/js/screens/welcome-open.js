// Первый экран открытого режима (19.11.2026): кода нет, человек жмёт «Продолжить». Код пришёл сам — в имени файла
// установщика (init().openCode); окно зовёт submitCode без кода, хост подставляет его и страница его не видит.
// Нет кода в имени, код просрочен или уже погашен, файл переименовали (17.12.2026): окно не просит ввести код и не гонит
// скачивать заново, а предлагает «Войти через Discord»: хост начинает установку без кода, сайт открывается сам, человек
// сверяет номер и нажимает одну кнопку (submitCode({discord:true}), экран «Подтвердите в браузере»).
// Слова без «беты» и без ввода кода: словарные ключи `open.*` (окно подставляет их вместо одноимённых, см. view.js).
import { h, icon } from "../dom.js";
import { formatBytes, shortenPath } from "../format.js";
import { button, callout, check, screen, setButton, stepper } from "../parts.js";
import { hintFor, waitLeft } from "./welcome.js";

const FOLDER_TEXT = { FOLDER_NOT_ALLOWED: "ready.folderProtected", FOLDER_NOT_WRITABLE: "ready.folderReadOnly" };
// Отказы по коду из имени файла, после которых «Установить» бесполезно: остаётся «Войти через Discord» без кода.
const DOWNLOAD_AGAIN = new Set([
  "CODE_FORMAT",
  "BETA_CODE_INVALID",
  "BETA_CODE_USED",
  "BETA_CODE_EXPIRED",
  "BETA_CODE_REVOKED",
  "BETA_NOT_REGISTERED",
]);

// Отказы, после которых «Продолжить» превращается в «Повторить»: сервер занят или не отвечает.
const RETRY_CODES = new Set(["BETA_UNAVAILABLE", "SERVER_UNAVAILABLE", "NETWORK_UNAVAILABLE", "RATE_LIMITED"]);

// Блок из нумерованных шагов (классы next-*, как «Что дальше» на скачивании): слова `<prefix>.<n>.title|text`.
// compact — только названия шагов, без пояснений (первый экран нового потока: место нужно под ярлыки).
function stepsBlock(t, prefix, count, compact = false) {
  const items = Array.from({ length: count }, (_, at) => {
    const n = at + 1;
    return h(
      "li",
      { class: "next-item" },
      h("span", { class: "next-num" }, String(n)),
      h("span", { class: "next-copy" }, h("b", {}, t(`${prefix}.${n}.title`)), h("span", {}, t(`${prefix}.${n}.text`))),
    );
  });
  return h(
    "section",
    { class: compact ? "next is-compact" : "next", "aria-label": t(`${prefix}.title`) },
    h("h3", { class: "next-title" }, t(`${prefix}.title`)),
    h("ol", { class: "next-list" }, items),
  );
}

export function mountWelcomeOpen(ctx) {
  const { t, locale, actions } = ctx;
  let state = ctx.state;
  let timer = 0;
  const hasCode = state.init?.openCode === true;
  // Кода в имени нет, а сервер не ответил: «нет связи» и «Повторить» (следующий init спросит сервер снова).
  const offline = state.init?.access === "unreachable";
  const stop = () => window.clearInterval(timer);
  // Кода из имени файла нет с самого начала или сервер отказал по нему: путь один, вход через Discord без кода.
  const needsDiscord = (current) => !offline && (!hasCode || DOWNLOAD_AGAIN.has(current.fieldError?.code));

  const submitBtn = button({
    label: t("welcome.submit"),
    variant: "primary",
    iconName: "download",
    block: true,
    onClick: () => actions.submitCode(),
  });
  const discordBtn = button({
    label: t("open.signin.button"),
    variant: "primary",
    iconName: "external",
    block: true,
    onClick: () => actions.submitCode({ discord: true }),
  });
  const retryBtn = button({ label: t("common.retry"), variant: "primary", iconName: "refresh", block: true, onClick: () => actions.recheck() });
  const changeBtn = state.init?.canChooseDir
    ? button({ label: t("ready.change"), variant: "ghost", iconName: "folder", onClick: () => actions.chooseInstallDir() })
    : null;
  const hint = h("div", { class: "field-hint", id: "open-hint", "aria-live": "polite", "data-tone": "" });
  const pathEl = h("span", { class: "path selectable", title: "" });
  const freeEl = h("span", { class: "meta-line" });
  const folderRow = h(
    "div",
    { class: "welcome-folder" },
    h("div", { class: "welcome-folder-text" }, h("span", { class: "welcome-folder-label" }, t("ready.folder")), pathEl),
    changeBtn,
  );
  const folderNote = h("div", { role: "status" });
  // Ярлыки выбираются здесь же: отдельного экрана «готово к установке» в этом потоке нет (app.js, installsAtOnce).
  const shortcutOptions = [
    ["ready.desktop", "desktopShortcut"],
    ["ready.menu", "startMenu"],
  ];
  // Ярлыки: с кодом из имени (установка сразу) выбираются здесь; после входа через Discord — на экране «готово к установке».
  const ticks = hasCode
    ? h(
        "div",
        { class: "welcome-ticks" },
        shortcutOptions.map(([key, option]) =>
          check({ checked: state.options?.[option] !== false, label: t(key), onChange: (on) => actions.setOption(option, on) }),
        ),
      )
    : null;

  const middle = offline
    ? callout({ tone: "info", iconName: "info", text: t("open.offline.hint") })
    : hasCode
      ? stepsBlock(t, "open.how", 3, true)
      : stepsBlock(t, "open.signin.how", 3);
  const body = [h("div", { class: "body-center" }, middle), hint];
  const foot = [ticks, hasCode ? submitBtn : null, discordBtn, retryBtn, h("div", { class: "screen-foot-row" }, h("span"), freeEl), folderRow, folderNote];
  // Заголовок: код из имени отказан (open.again.*), кода нет с самого начала (open.signin.*) или обычный первый экран.
  const titleKey = offline ? "open.offline" : hasCode ? "open.welcome" : "open.signin";
  const el = screen("welcome", {
    lead: stepper(t, 1),
    title: t(`${titleKey}.title`),
    text: t(`${titleKey}.text`),
    body,
    foot,
  });

  function render() {
    stop();
    const { submitting, fieldError, choosingDir, folderError } = state;
    const { installDir = "", freeBytes: free } = state.init ?? {};
    const left = waitLeft(fieldError);
    const busy = Boolean(submitting);
    const again = needsDiscord(state);
    const note = again && hasCode ? { tone: "warning", text: t("open.again.hint") } : hintFor(state, t, left);
    const folderKey = Object.hasOwn(FOLDER_TEXT, folderError) ? FOLDER_TEXT[folderError] : "ready.folderFailed";

    submitBtn.hidden = offline || again;
    if (ticks) ticks.hidden = offline || again;
    discordBtn.hidden = offline || !again;
    retryBtn.hidden = !offline;
    folderRow.hidden = !installDir;
    pathEl.textContent = shortenPath(installDir);
    pathEl.setAttribute("title", String(installDir));
    freeEl.textContent = Number.isFinite(free) ? t("welcome.free", { size: formatBytes(free, { t, locale }) }) : "";
    hint.setAttribute("data-tone", note?.tone ?? "");
    hint.replaceChildren(...(note ? [icon(note.tone === "error" ? "alert" : note.tone), h("span", null, note.text)] : []));
    folderNote.replaceChildren(...(folderError ? [callout({ tone: "danger", text: t(folderKey) })] : []));
    // Сервер не принимает установки или нет связи: кнопка становится «Повторить».
    const retry = RETRY_CODES.has(fieldError?.code);
    setButton(submitBtn, { label: t(busy ? "open.welcome.submitting" : retry ? "common.retry" : "welcome.submit"), disabled: left > 0 || busy, busy });
    setButton(discordBtn, { label: t(busy ? "open.signin.submitting" : retry ? "common.retry" : "open.signin.button"), disabled: left > 0 || busy, busy });
    if (changeBtn) setButton(changeBtn, { disabled: choosingDir === true || busy });
    if (left > 0) timer = window.setInterval(tick, 500);
  }

  // Отсчёт «подождите N с» после RATE_LIMITED: пока срок не вышел, перерисовываем; вышел — снимаем ошибку.
  const tick = () => {
    const until = state.fieldError?.until;
    if (until && until <= Date.now()) {
      stop();
      actions.clearFieldError();
      return;
    }
    render();
  };

  render();
  return {
    destroy: stop,
    el,
    focus() {
      (offline ? retryBtn : needsDiscord(state) ? discordBtn : submitBtn).focus();
    },
    update(next) {
      state = next;
      render();
    },
  };

}
