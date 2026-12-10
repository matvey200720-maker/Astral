// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const EMITTER_POINT = closedPart;
export const createLampScene = closedPart;
export const lampParticleLight = closedPart;
export const lampViewFrame = closedPart;
