// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const ParticlePicture = closedPart;
export const Section = closedPart;
export const Swatches = closedPart;
export default closedPart;
export const motionOptions = closedPart;
