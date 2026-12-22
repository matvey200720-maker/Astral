# Контрольные суммы

Здесь лежат SHA-256 файлов, которые раздаёт сайт astral-mods.online. Скачали установщик — посчитайте его сумму и сравните с таблицей. Совпала — файл тот, что выпустили мы, и по дороге его никто не подменил.

Обновлено: 19.12.2026.

## Как проверить

Windows, PowerShell:

```powershell
Get-FileHash .\AstralBetaSetup.exe -Algorithm SHA256
```

## Установщик

| Файл | Версия | Размер, байт | SHA-256 |
|---|---|---|---|
| `AstralBetaSetup.exe` | 1.0.19 | 10 360 320 | `74d69a6e4d874910ce2f74bdb7bbcb727f7e42bc507ff85a30fb98c913515f8f` |

## Выпуски (канал release)

Эти файлы приложение скачивает само при обновлении. Перед установкой оно сверяет их с манифестом выпуска, подписанным ключом Ed25519; закрытая часть ключа не хранится ни на сервере, ни на сайте.

| Версия | Файл | SHA-256 |
|---|---|---|
| 1.0.48 | `base.zip` | `a56e2db0df98df4c89c4dfad3d255a0e0c22cd2df268a67d7b6904cd38547c18` |
| 1.0.48 | `web.bundle` | `fda32daeaf3d39048634da9174937af3c4cb88967957c4341226387dbf251c86` |
| 1.0.48 | `manifest.json` | `797d48cfef65a6ffa173e3f81516056973e57236ac259c0d71148b3224ff3eda` |
| 1.0.47 | `base.zip` | `aa192df1c37c9acae6622ffd365bbaced1912b0d3002e5ab88dd26bfb4fcdd5d` |
| 1.0.47 | `web.bundle` | `60c4a1fd9e6caba81a97013ceae4d3388b40763efc34f87e5b7557e0a3327ccb` |
| 1.0.47 | `manifest.json` | `83e4836b8ba09a2f4efe2fd1e170dea1db0d5a46f4bf84b1a1d393aecace6812` |
| 1.0.46 | `base.zip` | `a823238d5232e25792f4221323e1eb5b1249dc0e933743438da4966fbd1ab097` |
| 1.0.46 | `web.bundle` | `0c579a5fc49408c43ef737b2e36e4b1ab5e05e5ccd72b73b4d5b4390165640a1` |
| 1.0.46 | `manifest.json` | `71ad3c072389a969aa76b7016e1ba6105aa27630fae812643a50fee0c60e4aa3` |
| 1.0.45 | `base.zip` | `228dca7d308875fb56913c0ec6a27678b1c3e772eb31639ed6d3b3df637c4330` |
| 1.0.45 | `web.bundle` | `d6020bada546d06f1ae2e4aea71081d2d1848cd830a6dc3aaf79dc8322473189` |
| 1.0.45 | `manifest.json` | `1ba828d30a076e3a5773759facdcf31ea419ef65e9e56d87c99cb6bc08c2d5cd` |
| 1.0.44 | `base.zip` | `e6951b6419f3a26d30677b53c4defe6de98b5629b7ca778b9f806fbc54bec6b7` |
| 1.0.44 | `web.bundle` | `cb69e1323da4062506567ed4e1bf24494c9cc2d2264b2d29b965022bf3935c80` |
| 1.0.44 | `manifest.json` | `88712089d430f7756986d9be085efb3f683306cbcdcb3c5a98645c385229539f` |
| 1.0.43 | `base.zip` | `3fbbe1092e28ec77749c635c05761639dce1631c40dcc1a64255691e4e585203` |
| 1.0.43 | `web.bundle` | `0979cad684f0170a4475b65f23fd384268ea57a1fbbdaf65915ddea9d773ca4e` |
| 1.0.43 | `manifest.json` | `cacb183a9daa9dc3fb0fdc88a245a95d0e588969cfa7fcdccca15e29c854c5b8` |
| 1.0.42 | `base.zip` | `e4ca8a9eec48e181df77fe008e2d45e1ac0a1dc94f2cc9cc3154d1750d6f11fd` |
| 1.0.42 | `web.bundle` | `4e54f232b0d3f7e81ae13ea65dd89edda88f5c3dd3f923fa3eb4cbd3ae6fcca5` |
| 1.0.42 | `manifest.json` | `02ae96eee7faae67c15601eada3bf5e313778462f95db835a75a732d3bd3429e` |
| 1.0.41 | `base.zip` | `956383c34d87baf3658241935b823eb79c8ec0987c1ca053542e8e198fc930e4` |
| 1.0.41 | `web.bundle` | `32649a654b7105e1d4404d239f70abf7a29d9e5e0b6f0b9d4b9be671435f7e46` |
| 1.0.41 | `manifest.json` | `8cfc56b2c7d4f436194d8d85e8c34ccf87a4f238ccbc2dbff5c2220a2580ea10` |
| 1.0.40 | `base.zip` | `ce0fd1cdc03c64876a89307db76eccf797d0e7f153c2611641b6c5d9802d3315` |
| 1.0.40 | `web.bundle` | `788e4acb99a4c32004eb7913e0c37ce035d055ac9a002a16b91206fc0d2d26bf` |
| 1.0.40 | `manifest.json` | `f27b3fa10d12df57cf6bf657c4b905cbb7858c032650c5d17e7c1c57b5893df1` |
| 1.0.39 | `base.zip` | `a3e94fcfb47395820cff0a4f6ca5ca9cf4b456701a496339f3cc292bbbc1c650` |
| 1.0.39 | `web.bundle` | `92ad1ed102f4e659dd1e20505b684af060ed800613c73846e7d184cc3169001b` |
| 1.0.39 | `manifest.json` | `cb26a831d1340346584cd2517c7a605a972b39a870919c52ba440828fcbac099` |
| 1.0.38 | `base.zip` | `cea9a5fb1df087feeabe710b4d9f560e9ae5f0673de4e17589e76a45656de3c1` |
| 1.0.38 | `web.bundle` | `7048bbbbad9d5b59e1a9c6a008a3f7fef940d9c16199b5851ce2265810a711bf` |
| 1.0.38 | `manifest.json` | `c3695e716a096a374d452ed814ce967d5d064dbde1eeb9f3560b2d3dcaac09fb` |
| 1.0.37 | `base.zip` | `1ead8f927c950d13beecaa9fcb990b6b831126c75cbd10064435fca31eaf264a` |
| 1.0.37 | `web.bundle` | `df944c3dab22285555dcff988764cddfda122c3dae49a6f3309e3324e7d170f7` |
| 1.0.37 | `manifest.json` | `4a32d28d881e96df77a71f6652ed11f17ba74f61e5d6028e838f3b37365ccc25` |
| 1.0.36 | `base.zip` | `3065fd46ac413a8e92932b090d4133cd57a29600f366703b427f3903347b9cab` |
| 1.0.36 | `web.bundle` | `fc5b8027c64144b27aae5831caaa2095b4d229bb0c33382a46b3ba86d92a7763` |
| 1.0.36 | `manifest.json` | `b885713b1391aae4028f963c7d5c463e425e540c41993767a7a3a8b0247b634c` |
| 1.0.35 | `base.zip` | `5123dd249621e11e9a08364089153986e10e6d582a8fdbe1061940a95e61d07d` |
| 1.0.35 | `web.bundle` | `d6239ad79846b350b298ddef9fd0456f4ba7872790b1f95cf091f3db37540221` |
| 1.0.35 | `manifest.json` | `15901f791dea8289b41444a615130a3c013e9ab89fa4da471a6f3834f9cc556d` |
| 1.0.34 | `base.zip` | `ccc661d21b40dbf093a83417434037dc10fb89408d7bd7631f34413a5177cfa9` |
| 1.0.34 | `web.bundle` | `182b7aa794a49da6b8f881fdd924c4f770ee17d3fa98537deb4d5860b2a3f0fa` |
| 1.0.34 | `manifest.json` | `80d1dea4d58e5f905bddf5b113cf48485b327a094d8ca5f0d9ffd622c91ae625` |
| 1.0.33 | `base.zip` | `b13774ada770e2bb3298f8842c46249250e842afbd571aee8172fb4716028972` |
| 1.0.33 | `web.bundle` | `974599af983201a6c84c70c0b01da2c765c5f4144834896e578a813ff0dd948a` |
| 1.0.33 | `manifest.json` | `a4dd0a2ce067b44409bb0f1ef594b7fa054cc69437a78dcc9b3a63eca9ffd732` |
| 1.0.32 | `base.zip` | `faefeb5a11b4ab9a72c6863306af213586e27aa11d7d7b6dc6d305260e13dae9` |
| 1.0.32 | `web.bundle` | `bdb393e0988736f4d3ed2c795438d61ae2499233a616bcc79da5b320f167c853` |
| 1.0.32 | `manifest.json` | `152771b38578e67e68811a9d77b64c0e26b95446ed9336ed27e59f0b139f0e51` |
| 1.0.31 | `base.zip` | `2b64ff60af90c1d0c7bcdb483bdac7aeb8cdd49b89af3b975a846a26f5153d89` |
| 1.0.31 | `web.bundle` | `731c9ab3734448cea89c09fa4a45de22313b89aeff7fa230308e931ce2ac3ed5` |
| 1.0.31 | `manifest.json` | `25a0a99bc6d8ceb970b6700d8924ade613e79e7c8845f1a8060d52b2e95bf2c3` |
| 1.0.30 | `base.zip` | `8ce47d6a836cb2077cf4b5c60fa45770314308bd4e557577f43256d6c84bd1e8` |
| 1.0.30 | `web.bundle` | `2940e5cbc67f44800be5d0d6ec6ecb0b155779f259b74c129bea194843ef5d0e` |
| 1.0.30 | `manifest.json` | `a719f5f1a7f90181b3260f7c9219b998932c2600ee0ba7c9bc66c98cff19d0ef` |
| 1.0.12 | `base.zip` | `f78396e04f6c1e67e81a8a9b91ad29177c7f93459104fb0e4275359f2ca51329` |
| 1.0.12 | `web.bundle` | `bf09f3bc20e4630bb7d8b771be75dc55e6a4fdb45c35803cbb3ea316ec74b3a1` |
| 1.0.12 | `manifest.json` | `118495a0c609610df3342e2a5d1b8fd2b7871e26cf788c58a33cc3a15599a0d8` |
| 1.0.11 | `base.zip` | `e24cb5de24a12303f069dd814f272169ca6441a35849b946592b1894486ec452` |
| 1.0.11 | `web.bundle` | `8dedb8b511926468bafa8d432a9b6f129481042fc7ac94c02d7c5d9217ba5b6b` |
| 1.0.11 | `manifest.json` | `560fc299c975b699dc7dacc9e6fdfbfc95e5c5fdd07792b27bfc22a7f9bfff7d` |

## Что эта сверка даёт и чего не даёт

Совпадение суммы означает одно: файл — тот самый, что выпустили мы. Оно не доказывает, что файл собран из этого репозитория байт в байт: здесь лежит очищенный снимок исходного кода, а не воспроизводимая сборка.

Таблица обновляется при каждом выпуске.
