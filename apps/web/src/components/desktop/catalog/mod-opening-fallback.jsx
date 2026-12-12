import ModOpeningFrame from "./ModOpeningFrame.jsx";

/* Запасной кадр страницы мода на время загрузки её куска: свои пропсы страницы — те же, что получит настоящая. */
export function modOpeningFallback(props) {
  if (!props?.mod) return null;
  return (
    <ModOpeningFrame
      mod={props.mod}
      label={props.backName || ""}
      onBack={props.onBack}
    />
  );
}
