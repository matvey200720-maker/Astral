import { TShirt } from "../../../../ui/icons.jsx";
import GameItemPicture from "../../../clothing/GameItemPicture.jsx";
import ProjectPicture from "../../../clothing/ProjectPicture.jsx";
import { folderGender } from "./wear-outfit.js";

/*
 * Вещь GTA, на место которой встанет заменёнка, в строке «Установить комплект». Порядок тот же, что у плитки выбора и у пары «Библиотеки» (`ClothingPairArt`): картинка вещи
 * из записи места (`picture`: фото сервера, снимок каталога; окно чужих адресов не грузит, её приносит Desktop) → снимок самой вещи из игры игрока → значок. Прежде строка
 * знала только снимок из игры: у вещи сервера с фото и у вещи, чей снимок ещё едет, слева стояло серое пустое место (жалоба владельца 09.12.2026: «Обувь» в окне комплекта).
 * Пол — по папке места: у подставленной из записи вещи пол вещи комплекта мог быть другим словом.
 */
export default function OutfitTargetPicture({ chosen, gender = "male" }) {
  const icon = <TShirt aria-hidden="true" />;
  const shot = (
    <GameItemPicture
      game={{
        gender: folderGender(chosen?.folder) || gender,
        component: chosen?.component,
        folder: chosen?.folder,
        drawable: chosen?.drawable,
      }}
      fallback={icon}
    />
  );
  return chosen?.picture ? (
    <ProjectPicture
      src={chosen.picture}
      fallback={shot}
      pendingFallback={icon}
    />
  ) : (
    shot
  );
}
