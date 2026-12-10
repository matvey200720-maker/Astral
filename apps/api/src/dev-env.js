/* `.env` из текущей папки читается только в разработке. Упакованная служба (`NODE_ENV=production` и
   `MODOVIK_LOCAL_DESKTOP=1`, их выставляет `apps/desktop/src/packaged-services.js`) чужой `.env` рядом с процессом не берёт.
   Отдельный модуль, чтобы читалось до остальных импортов `server.js`, как и прежний `dotenv/config`. Читается сразу,
   без ожидания: соседние импорты `server.js` берут окружение прямо при загрузке и ждать этот модуль не стали бы. */
import dotenv from "dotenv";

if (!(process.env.NODE_ENV === "production" && process.env.MODOVIK_LOCAL_DESKTOP === "1")) {
  dotenv.config();
}
