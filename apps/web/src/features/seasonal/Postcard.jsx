import PostcardOpen from "./PostcardOpen.jsx";
import PostcardPanel from "./PostcardPanel.jsx";
import { cardViewParam, statusOf } from "./postcard-shared.js";

export { statusOf };

// Открытка дня: два вида на выбор владельца — «панель» (`PostcardPanel`) и «раскрытая открытка» (`PostcardOpen`, две половины
// со сгибом, рисунок места и штемпель с числом дня). Стенд переключает их параметром `?xmas-card=b`, пока владелец не выбрал;
// у обоих одни состояния, одни слова и одни кнопки. Ключ по дню: выбор варианта и ответ установки не переходят в другой день.
export default function Postcard({ view, ...props }) {
  const Card = (view ?? cardViewParam()) === "b" ? PostcardOpen : PostcardPanel;
  return <Card key={props.door.day} {...props} />;
}
