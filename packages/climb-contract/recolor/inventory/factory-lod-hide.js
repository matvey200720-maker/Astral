/*
 * Сгенерировано scripts/audit-lod-removed.mjs --write-hide — руками не править.
 *
 * Дальние сущности (LOD) завода, что целиком состоят из убираемых вещей: когда убраны все их вещи, сущность прячется правкой карты,
 * иначе она рисовала бы убранное с дальности (аудит дальней прорисовки 14.12.2026). `items` — номера вещей (`inventory/factory.js`:
 * `scene.objects`), `archetype` и `position` — по ним сущность находят в карте, `map` — адрес карты в игре.
 */
export default Object.freeze({
  set: "factory",
  maps: [
    "update/x64/dlcpacks/mpheist/dlc.rpf:x64/levels/gta5/_hills/country_04/country_04_metadata.rpf/hei_cs4_13.ymap",
    "update:dlc_patch/mplowrider/x64/levels/gta5/_hills/country_04/country_04_metadata.rpf/lr_cs4_13.ymap",
    "x64t.rpf:levels/gta5/_hills/country_04/country_04_metadata.rpf/cs4_13.ymap",
  ],
  lod: [
    {
      archetype: 2097739222,
      position: [318.778, 2884.111, 42.417],
      level: "LOD",
      items: [15],
    },
    {
      archetype: 1570185355,
      position: [304.2, 2897.39, 42.501],
      level: "LOD",
      items: [16, 17],
    },
    {
      archetype: 1054649227,
      position: [306.28, 2900.371, 43.842],
      level: "LOD",
      items: [18, 19, 20],
    },
    {
      archetype: 3507756932,
      position: [291.219, 2815.042, 42.335],
      level: "LOD",
      items: [21, 22, 23],
    },
    {
      archetype: 1681185315,
      position: [292.012, 2813.104, 45.755],
      level: "LOD",
      items: [24],
    },
    {
      archetype: 734681622,
      position: [305.349, 2848.534, 42.394],
      level: "LOD",
      items: [25, 26],
    },
    {
      archetype: 2724426957,
      position: [316.681, 2889.096, 45.229],
      level: "LOD",
      items: [27, 28],
    },
    {
      archetype: 3731729005,
      position: [323.02, 2873.876, 44.055],
      level: "LOD",
      items: [29],
    },
    {
      archetype: 999228419,
      position: [274.661, 2888.542, 43.163],
      level: "LOD",
      items: [33, 34, 35, 36, 37],
    },
    {
      archetype: 2076436700,
      position: [259.472, 2879.798, 43.919],
      level: "LOD",
      items: [40, 41],
    },
    {
      archetype: 3510607380,
      position: [257.016, 2878.566, 43.919],
      level: "LOD",
      items: [42, 43],
    },
    {
      archetype: 2848122158,
      position: [268.398, 2844.798, 42.931],
      level: "LOD",
      items: [44, 45, 46, 47],
    },
    {
      archetype: 3740654003,
      position: [289.058, 2838.536, 42.928],
      level: "LOD",
      items: [48],
    },
    {
      archetype: 3879153033,
      position: [346.492, 2859.112, 42.537],
      level: "LOD",
      items: [49, 50, 51],
    },
    {
      archetype: 3175259039,
      position: [275.448, 2847.747, 43.311],
      level: "LOD",
      items: [52, 53],
    },
  ],
});
