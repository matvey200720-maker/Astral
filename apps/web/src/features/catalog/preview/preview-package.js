import { hasLocalPackage } from "../part-workshop.js";

/*
 * Общее у видов предпросмотра, которые собирает Astral Desktop по пакету части (арена — `arena-preview-hall.js`, места — `place-preview.js`): откуда взять пакет и как не просить
 * Desktop о той же сборке дважды (WP5, 26.11.2026: вынесено из загрузчика зала арены, поведение то же).
 */

/**
 * Разрешение каталога на пакет части: свой локальный пакет (разработка) берётся, только если каталог разрешения не дал.
 * @param {{ id: string, manifest?: object, packageBaseUrl?: string }} part
 * @param {(id: string) => Promise<{ manifest?: object, packageBaseUrl?: string } | null>} ask
 * @returns {Promise<{ manifest: object, baseUrl: string } | null>}
 */
export async function packageOf(part, ask) {
  const granted = await ask(part.id).catch(() => null);
  if (granted?.manifest?.version) return { manifest: granted.manifest, baseUrl: granted.packageBaseUrl || "" };
  if (hasLocalPackage(part) && part.manifest?.version) return { manifest: part.manifest, baseUrl: part.packageBaseUrl };
  return null;
}

/**
 * Одна просьба к Desktop на одну сборку: пока она идёт, второй зритель (закрыли окно и открыли снова) получает ту же, а не вторую. Готовый ответ тут не живёт — сборка может
 * весить сотни мегабайт, повтор держит сам Desktop. `keyOf(вход)` — что считается «той же сборкой».
 * @returns {{ (input: object, read: (input: object) => Promise<any>): Promise<any>, count(): number, forget(): void }}
 */
export function createOnce(keyOf) {
  const running = new Map();
  const once = (input, read) => {
    const key = keyOf(input);
    if (!running.has(key)) {
      const job = Promise.resolve().then(() => read(input));
      const drop = () => {
        if (running.get(key) === job) running.delete(key);
      };
      job.then(drop, drop);
      running.set(key, job);
    }
    return running.get(key);
  };
  once.count = () => running.size;
  once.forget = () => running.clear();
  return once;
}
