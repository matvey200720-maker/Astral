/*
 * Тело строки «Урон» вкладки «Счётчики» в виде V1 (10.12.2026, только альфа): как считается (сервер и честная подпись), цвет, где стоит,
 * «Выстрел» и «Убийство» для кадра; шрифт, размер, сброс и таблица стволов — в «Тонкой настройке». Поля и подписи — те же, что у прежней
 * панели (`reticle/ReticleDamage.jsx`); правка идёт через `s.patchDamage`.
 *
 * Своих чисел урона у человека нет (решение владельца 30.10.2026): таблица стволов только показывает то, что считает выбранный сервер.
 */
import {
  DAMAGE_COLOR_MODES,
  DAMAGE_COUNTER_LIMITS,
  DAMAGE_SCOPE_WEAPONS,
  DAMAGE_SERVERS,
  FILES_DAMAGE_SERVER,
  damageServer,
} from "@modovik/reticle-contract";
import { Target } from "../../../ui/icons.jsx";
import Button from "../../../ui/Button.jsx";
import ChoiceRadioGroup from "../../../ui/ChoiceRadioGroup.jsx";
import { V1Field, V1Fine } from "../../../ui/v1/index.js";
import { previewDamage } from "../reticle/ReticleDamage.jsx";
import {
  RETICLE_SNIPERS,
  RETICLE_WEAPONS,
  RETICLE_WEAPON_GROUPS,
} from "../reticle/reticle-weapons.js";
import { tr, useTr } from "../../../../locales/ui.js";
import { CounterFonts } from "./CounterAmmoV1.jsx";
import { Colour, Fine, Hint, Lim, Pair, Pick } from "./ReticleV1Kit.jsx";

const SCOPE_WEAPONS = RETICLE_SNIPERS.filter((weapon) =>
  DAMAGE_SCOPE_WEAPONS.includes(weapon.id),
);

/* Откуда таблица: адрес и дата страницы. */
function sourceLine(server) {
  if (!server.source) return "";
  const line = server.updated
    ? tr("Источник: {source}. Страница обновлена {updated}, сверено {checked}.")
    : tr("Источник: {source}, страницы стволов. Сверено {checked}.");
  return line
    .replace("{source}", server.source)
    .replace("{updated}", server.updated || "")
    .replace("{checked}", server.checked);
}

/* Числа выбранной таблицы: только показать, своих чисел здесь нет. */
function WeaponDamageList({ counter, weapons }) {
  return (
    <dl className="reticle-damage-weapons">
      {weapons.map((weapon) => {
        const value = previewDamage(counter, weapon.id);
        return (
          <div
            key={weapon.id}
            className="reticle-damage-weapon"
            data-damage-weapon={weapon.id}
          >
            <dt>{tr(weapon.label)}</dt>
            <dd>{value ? Math.round(value) : "—"}</dd>
          </div>
        );
      })}
    </dl>
  );
}

/** Урон стволов по таблице сервера — только в раскрытой «Тонкой настройке», поэтому и рисуется только по требованию. */
function WeaponTable({ counter, server, files }) {
  useTr();
  return (
    <>
      <Hint>
        {files
          ? tr(
              "Кадр считает по чистой игре, а «Применить» берёт числа из файлов вашей игры.",
            )
          : sourceLine(server)}
      </Hint>
      {files ? null : (
        <Hint>
          {tr("Прочерк — ствола нет в таблице, счётчик на нём молчит.")}
        </Hint>
      )}
      {RETICLE_WEAPON_GROUPS.map((group) => (
        <div
          key={group}
          className="reticle-damage-group"
          role="group"
          aria-label={tr(group)}
        >
          <h4 className="reticle-damage-group-title">{tr(group)}</h4>
          <WeaponDamageList
            counter={counter}
            weapons={RETICLE_WEAPONS.filter((weapon) => weapon.group === group)}
          />
        </div>
      ))}
      <div
        className="reticle-damage-group"
        role="group"
        aria-label={tr("Снайперские")}
      >
        <h4 className="reticle-damage-group-title">{tr("Снайперские")}</h4>
        <Hint>
          {tr(
            "У снайперок значение по оптике: игра берёт прицел у насадки, одной на несколько стволов.",
          )}
        </Hint>
        <WeaponDamageList counter={counter} weapons={SCOPE_WEAPONS} />
      </div>
      <Hint>
        {tr(
          "Если файлы оружия не прочитаются, «Применить» всё равно поставит счётчик, но считать он будет по классу: одно число на все стволы класса, а нет числа — молчит.",
        )}
      </Hint>
    </>
  );
}

export default function DamageBody({ s }) {
  useTr();
  const counter = s.damage;
  const set = (field, label) => (value) =>
    s.patchDamage({ [field]: value }, label, field);
  const limit = DAMAGE_COUNTER_LIMITS;
  const server = damageServer(counter.server);
  const files = server.id === FILES_DAMAGE_SERVER;
  const canShoot = Boolean(s.damageSample);
  return (
    <>
      <V1Field label={tr("Как считается")}>
        <ChoiceRadioGroup
          label={tr("Сервер")}
          value={counter.server}
          onChange={set("server", tr("Счётчик урона: сервер"))}
          options={DAMAGE_SERVERS.map((item) => ({
            value: item.id,
            title: tr(item.label),
            description: tr(item.note),
          }))}
        />
        <Hint>
          {files
            ? tr(
                "Число — урон ствола из файлов оружия вашей игры. На GTA 5 RP и Majestic RP урон считает сервер, там эти числа неверны.",
              )
            : tr(
                "Игра сообщает прицелу только факт попадания, без размера урона. Поэтому число — база ствола по телу вблизи: по броне и по HP одной суммой.",
              )}
        </Hint>
        <Hint>
          {tr(
            "Голову, руки и ноги, дальность, резист и бронебойность игра прицелу не сообщает. Точное число каждого выстрела показывает только сервер.",
          )}
        </Hint>
        {files ? null : (
          <Hint>
            {tr(
              "Ствола нет в таблице — счётчик на нём молчит: чужое число он не подставляет.",
            )}
          </Hint>
        )}
      </V1Field>
      <Pick
        label={tr("Цвет счётчика")}
        value={counter.colorMode}
        onChange={set("colorMode", tr("Счётчик урона: цвет"))}
        options={DAMAGE_COLOR_MODES.map((item) => ({
          value: item.id,
          label: tr(item.label),
          title: tr(item.note),
        }))}
      />
      {counter.colorMode === "rainbow" ? (
        <Lim
          label={limit.rainbowSpeed.label}
          value={counter.rainbowSpeed}
          limit={limit.rainbowSpeed}
          onChange={set("rainbowSpeed", tr("Счётчик урона: скорость перелива"))}
        />
      ) : (
        <Colour
          label={tr("Цвет числа")}
          value={counter.color}
          onChange={set("color", tr("Счётчик урона: цвет"))}
        />
      )}
      <Lim
        label={limit.opacity.label}
        value={counter.opacity}
        limit={limit.opacity}
        onChange={set("opacity", tr("Счётчик урона: прозрачность"))}
      />
      <Lim
        label={limit.x.label}
        value={counter.x}
        limit={limit.x}
        onChange={set("x", tr("Счётчик урона: место"))}
      />
      <Lim
        label={limit.y.label}
        value={counter.y}
        limit={limit.y}
        onChange={set("y", tr("Счётчик урона: место"))}
        note={tr(
          "Перетащите число в кадре — или задайте точку в точках экрана 1280×720. Число стоит серединой в этой точке и не привязано к прицелу.",
        )}
      />
      {/* То же, что сообщает игра: попадание и убийство. */}
      <div className="reticle-ammo-actions">
        <Button
          variant="secondary"
          size="sm"
          icon={<Target />}
          title={tr("Показать, как число суммируется и сбрасывается")}
          disabled={!canShoot}
          onClick={() => s.damageLayer.current?.hit(s.damageSample, false)}
        >
          {tr("Выстрел")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          title={tr("Попадание, которым игра сообщает об убийстве")}
          disabled={!canShoot}
          onClick={() => s.damageLayer.current?.hit(s.damageSample, true)}
        >
          {tr("Убийство")}
        </Button>
      </div>
      <Fine count={7}>
        <CounterFonts
          value={counter.font}
          onChange={set("font", tr("Счётчик урона: шрифт"))}
          note={false}
        />
        <Lim
          label={limit.size.label}
          value={counter.size}
          limit={limit.size}
          onChange={set("size", tr("Счётчик урона: размер"))}
        />
        <Lim
          label={limit.outline.label}
          value={counter.outline}
          limit={limit.outline}
          onChange={set("outline", tr("Счётчик урона: обводка"))}
        />
        <Pair
          label={tr("Вид числа")}
          value={counter.minus}
          onChange={set("minus", tr("Счётчик урона: знак минус"))}
          options={[
            [true, "\u221250"],
            [false, "50"],
          ]}
        />
        <Pair
          label={tr("На попадание")}
          value={counter.bump}
          onChange={set("bump", tr("Счётчик урона: толчок"))}
          note={tr("Число на миг становится крупнее")}
          options={[
            [true, tr("С толчком")],
            [false, tr("Без толчка")],
          ]}
        />
        <Lim
          label={limit.resetSeconds.label}
          value={counter.resetSeconds}
          limit={limit.resetSeconds}
          onChange={set("resetSeconds", tr("Счётчик урона: сброс"))}
          note={tr(
            "Столько секунд без попаданий число держится и гаснет, потом сумма обнуляется.",
          )}
        />
        <Pair
          label={tr("После убийства")}
          value={counter.resetOnKill}
          onChange={set(
            "resetOnKill",
            tr("Счётчик урона: сброс после убийства"),
          )}
          note={tr(
            "Число дотлевает как обычно, а следующее попадание начинает новую сумму",
          )}
          options={[
            [true, tr("Сбрасывать")],
            [false, tr("Копить")],
          ]}
        />
      </Fine>
      <WeaponsFine counter={counter} server={server} files={files} />
    </>
  );
}

/** «Урон стволов» — отдельная «Тонкая настройка»: длинная таблица не должна растягивать строку. */
function WeaponsFine({ counter, server, files }) {
  useTr();
  return (
    <V1Fine title={tr("Урон стволов")}>
      <WeaponTable counter={counter} server={server} files={files} />
    </V1Fine>
  );
}
