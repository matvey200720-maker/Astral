/* locale-self-contained: все шесть языков (ru, uk, en, de, pl, fr) написаны в этом файле, словарь `ui-text` ему не нужен. */
/*
 * «Интерьеры серверов», отчёт установки: «3 вещи», «2 модели» — число со словом в форме языка (как `server-interiors-gaps-copy.js`). Формы после числа
 * в именительном: дальше в строке идёт причина через двоеточие.
 */

import { pluralForm } from "./server-interiors-gaps-copy.js";

const NBSP = "\u00a0";

const WORDS = Object.freeze({
  thing: {
    ru: ["вещь", "вещи", "вещей"],
    uk: ["річ", "речі", "речей"],
    en: ["item", "items"],
    de: ["Objekt", "Objekte"],
    pl: ["przedmiot", "przedmioty", "przedmiotów"],
    fr: ["objet", "objets"],
  },
  part: {
    ru: ["часть здания", "части здания", "частей здания"],
    uk: ["частина будівлі", "частини будівлі", "частин будівлі"],
    en: ["building part", "building parts"],
    de: ["Gebäudeteil", "Gebäudeteile"],
    pl: ["część budynku", "części budynku", "części budynku"],
    fr: ["partie du bâtiment", "parties du bâtiment"],
  },
  sheet: {
    ru: ["лист", "листа", "листов"],
    uk: ["лист", "листи", "листів"],
    en: ["sheet", "sheets"],
    de: ["Blatt", "Blätter"],
    pl: ["arkusz", "arkusze", "arkuszy"],
    fr: ["feuille", "feuilles"],
  },
  file: {
    ru: ["файл", "файла", "файлов"],
    uk: ["файл", "файли", "файлів"],
    en: ["file", "files"],
    de: ["Datei", "Dateien"],
    pl: ["plik", "pliki", "plików"],
    fr: ["fichier", "fichiers"],
  },
  model: {
    ru: ["модель", "модели", "моделей"],
    uk: ["модель", "моделі", "моделей"],
    en: ["model", "models"],
    de: ["Modell", "Modelle"],
    pl: ["model", "modele", "modeli"],
    fr: ["modèle", "modèles"],
  },
  object: {
    ru: ["объект", "объекта", "объектов"],
    uk: ["об’єкт", "об’єкти", "об’єктів"],
    en: ["object", "objects"],
    de: ["Objekt", "Objekte"],
    pl: ["obiekt", "obiekty", "obiektów"],
    fr: ["objet", "objets"],
  },
  edit: {
    ru: ["правка", "правки", "правок"],
    uk: ["правка", "правки", "правок"],
    en: ["edit", "edits"],
    de: ["Änderung", "Änderungen"],
    pl: ["zmiana", "zmiany", "zmian"],
    fr: ["modification", "modifications"],
  },
});

/* Чем считается причина. */
const UNIT_OF = Object.freeze({
  vanilla: "thing",
  itemStock: "thing",
  itemFragment: "thing",
  bundleItem: "thing",
  shellHide: "thing",
  missing: "thing",
  unreadSheets: "thing",
  itemModelKind: "thing",
  itemLimit: "thing",
  itemBuild: "thing",
  extraRoom: "thing",
  packExterior: "part",
  noPart: "part",
  mapEntry: "part",
  noPartModel: "part",
  noPartSheet: "sheet",
  sharedSheet: "sheet",
  stockSheetShared: "sheet",
  stockSheetLost: "sheet",
  stockSheetFile: "sheet",
  stockSheetBig: "sheet",
  stockSheetGuard: "sheet",
  stockSheetMissing: "sheet",
  stockSheetPartial: "sheet",
  sheetFilesCut: "sheet",
  stockFileShared: "file",
  sheetOrphan: "sheet",
  sheetSkipped: "sheet",
  gameFile: "file",
  modelsOff: "object",
  modelsOutside: "object",
  modelsSkipped: "object",
});

/** «3 вещи», «1 модель»: число и слово на языке окна. Незнакомая причина — «правки». */
export function reportCount(language, kind, count) {
  const forms = WORDS[UNIT_OF[kind] || "edit"];
  const list = forms[language] || forms.en;
  const form = pluralForm(language, count);
  const index =
    list.length === 2
      ? form === "one"
        ? 0
        : 1
      : ({ one: 0, few: 1 }[form] ?? 2);
  return `${count}${NBSP}${list[index]}`;
}
