// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const CANCEL_GRACE_MS = closedPart;
export const ENGINE_IDLE_MS = closedPart;
export const INSTALL_ENV_KEYS = closedPart;
export const RUST_SERVE_COMMANDS = closedPart;
export const RUST_SERVE_INSTALL_COMMANDS = closedPart;
export const createRustEngineService = closedPart;
export const rustInstallServeEnabled = closedPart;
export const rustServeEnabled = closedPart;
