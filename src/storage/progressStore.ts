import type { AssessmentAttempt, LessonProgressRecord } from '@/core/contracts/learning';
import { DEFAULT_USER_PREFERENCES, type UserPreferences } from '@/core/contracts/preferences';
import type { ScenarioRunState } from '@/core/contracts/scenario';

const DB_NAME = 'safety-universe-db';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const SNAPSHOT_KEY = 'user_snapshot_v1';
const CHANNEL_NAME = 'safety-universe-sync';

export interface StoredProgressSnapshot {
  readonly schemaVersion: 1;
  readonly updatedAt: string;
  readonly preferences: UserPreferences;
  readonly lessons: Readonly<Record<string, LessonProgressRecord>>;
  readonly attempts: readonly AssessmentAttempt[];
  readonly scenarios: Readonly<Record<string, ScenarioRunState>>;
}

export type StorageWriteResult =
  | { readonly ok: true; readonly persistedTo: 'indexeddb' | 'memory' }
  | {
      readonly ok: false;
      readonly errorCode: 'QUOTA_EXCEEDED' | 'STORAGE_UNAVAILABLE' | 'INVALID_DATA' | 'UNKNOWN';
      readonly message: string;
    };

export function createEmptySnapshot(): StoredProgressSnapshot {
  return {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    preferences: { ...DEFAULT_USER_PREFERENCES },
    lessons: {},
    attempts: [],
    scenarios: {},
  };
}

function isValidSnapshot(value: unknown): value is StoredProgressSnapshot {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<StoredProgressSnapshot>;
  return (
    candidate.schemaVersion === 1 &&
    typeof candidate.updatedAt === 'string' &&
    typeof candidate.preferences === 'object' &&
    candidate.preferences !== null &&
    typeof candidate.lessons === 'object' &&
    candidate.lessons !== null &&
    Array.isArray(candidate.attempts) &&
    typeof candidate.scenarios === 'object' &&
    candidate.scenarios !== null
  );
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('STORAGE_UNAVAILABLE'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Не удалось открыть IndexedDB.'));
  });
}

export class ProgressStore {
  private memoryFallback: StoredProgressSnapshot = createEmptySnapshot();
  private channel: BroadcastChannel | null = null;
  private listeners = new Set<(snapshot: StoredProgressSnapshot) => void>();

  constructor() {
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
        this.channel.onmessage = (event: MessageEvent<unknown>) => {
          if (isValidSnapshot(event.data)) {
            this.memoryFallback = event.data;
            this.emit(event.data);
          }
        };
      } catch {
        this.channel = null;
      }
    }
  }

  subscribe(listener: (snapshot: StoredProgressSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(snapshot: StoredProgressSnapshot): void {
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  async load(): Promise<{
    readonly snapshot: StoredProgressSnapshot;
    readonly warning?: string;
  }> {
    try {
      const db = await openDatabase();
      const value = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(STORE_KV, 'readonly');
        const store = tx.objectStore(STORE_KV);
        const req = store.get(SNAPSHOT_KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('Ошибка чтения IndexedDB.'));
      });
      db.close();

      if (isValidSnapshot(value)) {
        this.memoryFallback = value;
        return { snapshot: value };
      }

      return { snapshot: this.memoryFallback };
    } catch {
      return {
        snapshot: this.memoryFallback,
        warning:
          'Локальное хранилище IndexedDB недоступно (например, режим инкогнито или ограничение браузера). Прогресс сохраняется только до закрытия вкладки — используйте экспорт JSON.',
      };
    }
  }

  async save(snapshot: StoredProgressSnapshot): Promise<StorageWriteResult> {
    const stamped: StoredProgressSnapshot = {
      ...snapshot,
      updatedAt: new Date().toISOString(),
    };
    this.memoryFallback = stamped;

    try {
      const db = await openDatabase();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_KV, 'readwrite');
        tx.objectStore(STORE_KV).put(stamped, SNAPSHOT_KEY);
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error ?? new Error('Транзакция записи прервана.'));
        tx.onerror = () => reject(tx.error ?? new Error('Ошибка записи IndexedDB.'));
      });
      db.close();

      this.channel?.postMessage(stamped);
      this.emit(stamped);
      return { ok: true, persistedTo: 'indexeddb' };
    } catch (error) {
      const isQuota =
        error instanceof DOMException &&
        (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED');

      if (isQuota) {
        return {
          ok: false,
          errorCode: 'QUOTA_EXCEEDED',
          message:
            'Недостаточно места в локальном хранилище браузера. Освободите место или экспортируйте прогресс в файл JSON.',
        };
      }

      if (error instanceof Error && error.message === 'STORAGE_UNAVAILABLE') {
        return {
          ok: false,
          errorCode: 'STORAGE_UNAVAILABLE',
          message:
            'IndexedDB недоступен. Прогресс не сохранён на диск — воспользуйтесь экспортом JSON.',
        };
      }

      return {
        ok: false,
        errorCode: 'UNKNOWN',
        message: 'Не удалось подтвердить сохранение прогресса в браузере. Рекомендуется экспорт JSON.',
      };
    }
  }

  exportJson(snapshot: StoredProgressSnapshot): string {
    return JSON.stringify(snapshot, null, 2);
  }

  async importJson(rawJson: string): Promise<{
    readonly result: StorageWriteResult;
    readonly snapshot?: StoredProgressSnapshot;
  }> {
    try {
      const parsed: unknown = JSON.parse(rawJson);
      if (!isValidSnapshot(parsed)) {
        return {
          result: {
            ok: false,
            errorCode: 'INVALID_DATA',
            message: 'Файл не соответствует формату резервной копии SAFETY UNIVERSE (версия 1).',
          },
        };
      }
      const writeResult = await this.save(parsed);
      return { result: writeResult, snapshot: parsed };
    } catch {
      return {
        result: {
          ok: false,
          errorCode: 'INVALID_DATA',
          message: 'Не удалось прочитать JSON-файл резервной копии.',
        },
      };
    }
  }

  destroy(): void {
    this.channel?.close();
    this.listeners.clear();
  }
}

export const progressStore = new ProgressStore();
