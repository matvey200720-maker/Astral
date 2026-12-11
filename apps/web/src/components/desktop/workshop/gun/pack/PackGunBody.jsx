/*
 * Ствол ганпака, раскрытый на месте (вариант 1 мастерской, слово владельца 10.12.2026). Ствол уже крупно в кадре (`scene.isolate`), здесь — что с ним делать:
 * сверху «Размер» (альфа 155, п. 15: не в «Тонкой настройке» под плитками), видимая кнопка «Модель из другого ганпака», какая модель стоит (галерея картинками,
 * первая плитка — своя .glb). Покраска, украшения и наклейки — карандашом в шапке строки. Всё пишется в черновик ствола (`usePackGunEdit`), сцена перерисовывает
 * ствол на месте.
 */

import { sourceLabel } from "@modovik/gun-studio";
import { Crosshair, Stack } from "../../../../ui/icons.jsx";
import Button from "../../../../ui/Button.jsx";
import Slider from "../../../../ui/Slider.jsx";
import TextField from "../../../../ui/TextField.jsx";
import { V1Gallery } from "../../../../ui/v1/index.js";
import GunDonorBrowse from "../panels/GunDonorBrowse.jsx";
import { slotInfo } from "./pack-rows.jsx";
import { tr, useTr } from "../../../../../locales/ui.js";

function modelMeta(entry, donorOf) {
  if (entry.source === "gunpack") return entry.packName;
  if (donorOf?.(entry)) return tr("Из другого ганпака");
  return tr(sourceLabel(entry.source));
}

function SearchRow({ label, placeholder, value, onChange }) {
  return (
    <div className="gun-model-search">
      <TextField
        label={label}
        type="search"
        placeholder={placeholder}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}

export default function PackGunBody({ edit, onOpenStudio }) {
  useTr();
  const info = slotInfo(edit.slot);
  const { donor } = edit;
  const percent = Math.round(edit.scale * 100);
  return (
    <div className="gun-pack-body" aria-label={info ? tr(info.ru) : undefined}>
      {edit.sizable ? (
        <Slider
          label={tr("Размер")}
          value={percent}
          min={50}
          max={200}
          unit="%"
          onChange={(value) => edit.setScale(value / 100)}
        />
      ) : null}
      <Button
        variant="secondary"
        size="sm"
        className="gun-pack-donor"
        icon={<Stack aria-hidden="true" />}
        aria-expanded={donor.open}
        onClick={() => donor.setOpen(!donor.open)}
      >
        {tr("Модель из другого ганпака")}
      </Button>
      {donor.open ? (
        <GunDonorBrowse
          items={donor.items}
          slotId={edit.slot}
          activeModId={donor.activeModId}
          onPick={donor.pick}
          onExit={() => donor.setOpen(false)}
          renderSearch={(field) => <SearchRow {...field} />}
        />
      ) : (
        <V1Gallery
          label={tr("Какой ствол в паке")}
          size="lg"
          own={{
            label: tr("Своя модель"),
            title: tr(".glb с ПК"),
            onClick: () => onOpenStudio("view"),
          }}
          items={edit.variants.map((entry) => {
            const src = entry.preview || edit.thumbs.get(entry.id) || "";
            const meta = modelMeta(entry, edit.donorOf);
            return {
              id: entry.id,
              label: tr(entry.name),
              title: [tr(entry.name), meta].filter(Boolean).join(" — "),
              image: src || null,
              icon: <Crosshair weight="duotone" aria-hidden="true" />,
              badge: meta || null,
            };
          })}
          value={edit.model?.id || ""}
          onChange={edit.chooseModel}
        />
      )}
    </div>
  );
}
