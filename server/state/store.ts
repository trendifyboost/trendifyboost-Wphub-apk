import { promises as fs } from 'node:fs';
import path from 'node:path';

export interface Store<T> {
  load(): Promise<T>;
  read(): T;
  mutate(fn: (draft: T) => void): T;
  flush(): Promise<void>;
}

/**
 * JSON-file store with atomic writes. Deliberately never `import`s the state
 * file, so watchers (tsx watch / Vite) don't restart on every heartbeat write.
 */
export function createStore<T>({ filePath, fallback }: { filePath: string; fallback: () => T }): Store<T> {
  let state: T = fallback();
  let saveTimer: NodeJS.Timeout | null = null;
  let dirty = false;
  let chain: Promise<void> = Promise.resolve();

  async function readJson(file: string): Promise<T> {
    const raw = await fs.readFile(file, 'utf8');
    return JSON.parse(raw) as T;
  }

  async function load(): Promise<T> {
    try {
      state = await readJson(filePath);
    } catch {
      try {
        state = await readJson(`${filePath}.bak`);
        console.warn(`[familyguard] state file was unreadable; recovered from ${filePath}.bak`);
      } catch {
        state = fallback();
      }
    }
    return state;
  }

  async function persist(): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(state, null, 2), 'utf8');
    try {
      await fs.copyFile(filePath, `${filePath}.bak`);
    } catch {
      // no previous file to back up
    }
    await fs.rename(tmp, filePath);
  }

  function commit(): Promise<void> {
    chain = chain.then(async () => {
      if (!dirty) return;
      dirty = false;
      try {
        await persist();
      } catch (error) {
        dirty = true;
        console.error('[familyguard] failed to persist state:', error);
      }
    });
    return chain;
  }

  function scheduleSave(): void {
    dirty = true;
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      void commit();
    }, 200);
  }

  return {
    load,
    read: () => state,
    mutate(fn) {
      fn(state);
      scheduleSave();
      return state;
    },
    async flush() {
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      dirty = true;
      await commit();
    },
  };
}
