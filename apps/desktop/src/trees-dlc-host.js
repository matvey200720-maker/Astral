/*
 * Основа пакета деревьев Astral `astral_trees` (`trees-dlc.js`, 03.12.2026) —
 * `content.xml`, `setup2.xml` и два пустых архива.
 *
 * Устройство — то же, что у пакета мест (`places-dlc-host.js`): архив
 * описаний пропов — `RPF_FILE` с `overlay`, описания из архивов данных карты
 * — своим архивом с `overlay`, `loadCompletely` и `CONTENTS_DLC_MAP_DATA`, как
 * `…_metadata.rpf` пакетов Rockstar. Оба — в наборе `GROUP_STARTUP`; пакет —
 * `EXTRACONTENT_COMPAT_PACK`, `order` 108. Манифестов (`_manifest.ymf`) пакет
 * не везёт, запросов типов тоже: типы пропов просят сами паки игры
 * (`DLC_ITYP_REQUEST`), а `overlay` подменяет файл под тем же именем.
 *
 * Собирается помощником RPF и перепроверяется по отпечатку.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fingerprintSha256 as sha256File } from "@modovik/install-engine/file-fingerprint.js";
import {
  TREES_DLC_METADATA,
  TREES_DLC_ORDER,
  TREES_DLC_STREAM,
  TREES_DLC_TARGET,
} from "@modovik/install-engine/trees-dlc.js";
import { createRpfArchive } from "./rpf-composer.js";

const HOST_SCHEMA = 1;
const DEVICE = "ASTRAL_TREES";
const OWNER = "@astral-trees-host";

const streamItem = (filename) => `    <Item>
      <filename>${filename}</filename>
      <fileType>RPF_FILE</fileType>
      <overlay value="true" />
      <disabled value="true" />
      <persistent value="true" />
    </Item>`;
const metadataItem = (filename) => `    <Item>
      <filename>${filename}</filename>
      <fileType>RPF_FILE</fileType>
      <overlay value="true" />
      <disabled value="true" />
      <persistent value="true" />
      <loadCompletely value="true" />
      <contents>CONTENTS_DLC_MAP_DATA</contents>
    </Item>`;

/** `content.xml` и `setup2.xml` пакета: что монтировать и когда. */
export function treesHostMetadata() {
  const stream = `dlc_${DEVICE}:/${TREES_DLC_STREAM}`;
  const metadata = `dlc_${DEVICE}:/${TREES_DLC_METADATA}`;
  return {
    content: `<?xml version="1.0" encoding="utf-8"?>
<CDataFileMgr__ContentsOfDataFileXml>
  <disabledFiles />
  <includedXmlFiles />
  <dataFiles>
${streamItem(stream)}
${metadataItem(metadata)}
  </dataFiles>
  <contentChangeSets>
    <Item>
      <changeSetName>CCS_${DEVICE}_STREAMING</changeSetName>
      <filesToEnable><Item>${stream}</Item><Item>${metadata}</Item></filesToEnable>
    </Item>
  </contentChangeSets>
  <patchFiles />
</CDataFileMgr__ContentsOfDataFileXml>
`,
    setup: `<?xml version="1.0" encoding="utf-8"?>
<SSetupData>
  <deviceName>dlc_${DEVICE}</deviceName>
  <datFile>content.xml</datFile>
  <timeStamp>01/01/2026 00:00:00</timeStamp>
  <nameHash>${DEVICE}</nameHash>
  <contentChangeSets />
  <contentChangeSetGroups>
    <Item>
      <NameHash>GROUP_STARTUP</NameHash>
      <ContentChangeSets><Item>CCS_${DEVICE}_STREAMING</Item></ContentChangeSets>
    </Item>
  </contentChangeSetGroups>
  <startupScript />
  <scriptCallstackSize value="0" />
  <type>EXTRACONTENT_COMPAT_PACK</type>
  <order value="${TREES_DLC_ORDER}" />
  <minorOrder value="0" />
  <isLevelPack value="false" />
  <dependencyPackHash />
  <requiredVersion />
  <subPackCount value="0" />
</SSetupData>
`,
  };
}

async function hostReady(host, metadataFile) {
  try {
    const metadata = JSON.parse(await fs.readFile(metadataFile, "utf8"));
    const stat = await fs.lstat(host);
    return Boolean(
      metadata.schema === HOST_SCHEMA &&
      stat.isFile() &&
      !stat.isSymbolicLink() &&
      stat.size > 16 &&
      metadata.sha256 === (await sha256File(host)),
    );
  } catch {
    return false;
  }
}

/** Основа пакета в кэше приложения — одна на машину. Путь к `dlc.rpf`. */
export async function prepareTreesDlcHost({
  stateDir,
  gameRoot,
  edition = "Legacy",
  create = createRpfArchive,
}) {
  const directory = path.join(
    stateDir,
    "bootstrap",
    `trees-dlc-v${HOST_SCHEMA}`,
  );
  const host = path.join(directory, "dlc.rpf");
  const metadataFile = path.join(directory, "host.json");
  if (await hostReady(host, metadataFile)) return host;
  await fs.mkdir(directory, { recursive: true });
  const stage = path.join(directory, `.stage-${randomUUID()}`);
  await fs.mkdir(stage);
  try {
    const metadata = treesHostMetadata();
    /* Пустых архивов в RPF не бывает: каждый архив пакета держит метка. */
    const markerFile = path.join(stage, "marker.json");
    await fs.writeFile(
      markerFile,
      Buffer.from(
        JSON.stringify({ product: "Astral", schema: HOST_SCHEMA }),
        "utf8",
      ),
    );
    const markerSha = await sha256File(markerFile);
    const operations = [];
    for (const [entry, bytes] of [
      ["content.xml", Buffer.from(metadata.content, "utf8")],
      ["setup2.xml", Buffer.from(metadata.setup, "utf8")],
    ]) {
      const file = path.join(stage, entry);
      await fs.writeFile(file, bytes);
      operations.push({
        entry,
        source: file,
        sha256: await sha256File(file),
        modId: OWNER,
        action: "import",
      });
    }
    for (const archive of [TREES_DLC_STREAM, TREES_DLC_METADATA])
      operations.push({
        entry: `${archive}/astral_host.json`,
        source: markerFile,
        sha256: markerSha,
        modId: OWNER,
        action: "import",
      });
    const output = path.join(stage, "dlc.rpf");
    const result = await create({
      outputArchive: output,
      archiveTarget: TREES_DLC_TARGET,
      edition,
      gameRoot,
      operations,
    });
    await fs.rm(host, { force: true });
    await fs.rename(output, host);
    await fs.writeFile(
      metadataFile,
      `${JSON.stringify({ schema: HOST_SCHEMA, sha256: result?.outputSha256 || (await sha256File(host)) }, null, 2)}\n`,
    );
    return host;
  } finally {
    await fs.rm(stage, { recursive: true, force: true }).catch(() => {});
  }
}
