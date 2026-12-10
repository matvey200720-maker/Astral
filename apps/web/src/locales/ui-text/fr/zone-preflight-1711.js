/*
 * Французский к zone-preflight-1711.js (отказ проверки перед установкой, 17.11.2026): на «vous»; неразрывные пробелы (в кавычках « » и перед двоеточием) записаны escape-ом, не символом.
 */
export const frZonePreflight1711 = {
  "В архиве игры уже лежит файл {file}":
    "L’archive du jeu contient déjà le fichier {file}",
  "Его оставила прежняя установка или другая сборка, а пакет добавляет его как новый. Верните оригинальные файлы проверкой целостности игры: {verify} Моды из update.rpf при этом пропадут. Затем поставьте нужное через Astral и нажмите «Повторить». Не помогло — скачайте журнал ({logs}) и пришлите в поддержку. Путь к файлу — в «Подробностях». В игру ничего не записано.":
    "Il a été laissé par une installation précédente ou par un autre build, alors que le paquet l’ajoute comme nouveau. Restaurez les fichiers d’origine en vérifiant l’intégrité du jeu\u00a0: {verify} Les mods dans update.rpf seront alors perdus. Installez ensuite ce qu’il faut via Astral et cliquez sur «\u00a0Réessayer\u00a0». Si cela ne suffit pas, téléchargez le journal ({logs}) et envoyez-le au support. Le chemin du fichier est indiqué dans «\u00a0Détails\u00a0». Rien n’a été écrit dans le jeu.",
  "Файл {file} в архиве игры не сходится с пакетом":
    "Le fichier {file} de l’archive du jeu ne correspond pas au paquet",
  "Пакет рассчитан на другое состояние файлов игры. Верните оригинальные файлы проверкой целостности игры: {verify} Моды из update.rpf при этом пропадут. Затем поставьте нужное через Astral и нажмите «Повторить». Не помогло — скачайте журнал ({logs}) и пришлите в поддержку. Путь к файлу — в «Подробностях». В игру ничего не записано.":
    "Le paquet est prévu pour un autre état des fichiers du jeu. Restaurez les fichiers d’origine en vérifiant l’intégrité du jeu\u00a0: {verify} Les mods dans update.rpf seront alors perdus. Installez ensuite ce qu’il faut via Astral et cliquez sur «\u00a0Réessayer\u00a0». Si cela ne suffit pas, téléchargez le journal ({logs}) et envoyez-le au support. Le chemin du fichier est indiqué dans «\u00a0Détails\u00a0». Rien n’a été écrit dans le jeu.",
  /* Запись оставила работа Astral или сам Astral (09.12.2026): слова окна без проверки целостности игры — `utils/installFailure.js`, `refineEntryPresent`. */
  "В архиве игры лежит запись работы «{work}»":
    "L’archive du jeu contient une entrée du travail « {work} »",
  "Пакет добавляет её как новую, а она уже принадлежит этой работе. Снимите «{work}» в Библиотеке и нажмите «Повторить». Проверка целостности игры не нужна: она убрала бы все моды из update.rpf. Не помогло — скачайте журнал ({logs}) и пришлите в поддержку. Путь к файлу — в «Подробностях». В игру ничего не записано.":
    "Le paquet l’ajoute comme nouvelle, mais elle appartient déjà à ce travail. Retirez « {work} » dans la Bibliothèque et cliquez sur « Réessayer ». La vérification de l’intégrité du jeu n’est pas nécessaire : elle supprimerait tous les mods de update.rpf. Si cela ne suffit pas, téléchargez le journal ({logs}) et envoyez-le au support. Le chemin du fichier est indiqué dans « Détails ». Rien n’a été écrit dans le jeu.",
  "В архиве игры лежит след прежней установки Astral":
    "L’archive du jeu contient un reste d’une installation précédente d’Astral",
  "Это запись самого Astral, а не игры, и проверка целостности игры не нужна: она убрала бы все моды из update.rpf. Нажмите «Повторить». Не помогло — снимите работу, которую ставили последней, и нажмите «Повторить» ещё раз, а если и это не помогло — скачайте журнал ({logs}) и пришлите в поддержку. Путь к файлу — в «Подробностях». В игру ничего не записано.":
    "Il s’agit d’une entrée d’Astral lui-même, pas d’un fichier du jeu : la vérification de l’intégrité du jeu n’est donc pas nécessaire, elle supprimerait tous les mods de update.rpf. Cliquez sur « Réessayer ». Si cela ne suffit pas, retirez le travail installé en dernier et cliquez de nouveau sur « Réessayer » ; si cela ne suffit toujours pas, téléchargez le journal ({logs}) et envoyez-le au support. Le chemin du fichier est indiqué dans « Détails ». Rien n’a été écrit dans le jeu.",
};
