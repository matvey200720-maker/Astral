// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const AGENT_FLAG = closedPart;
export const AGENT_TASK_NAME = closedPart;
export const agentCommand = closedPart;
export const agentTaskXml = closedPart;
export const createAgentStartup = closedPart;
