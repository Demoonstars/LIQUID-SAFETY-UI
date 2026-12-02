import type { ResourceRecord, ResourceRegistryContract } from '@/core/contracts/engine';

interface InternalResourceEntry<T = unknown> {
  readonly id: string;
  readonly kind: ResourceRecord['kind'];
  readonly approxBytes: number;
  readonly owners: Set<string>;
  readonly resource: T;
  readonly onDispose: (resource: T) => void;
  lastUsedAt: number;
}

export class ResourceRegistry implements ResourceRegistryContract {
  private readonly entries = new Map<string, InternalResourceEntry>();

  acquire<T>(
    id: string,
    ownerId: string,
    kind: ResourceRecord['kind'],
    approxBytes: number,
    factory: () => T,
    onDispose: (resource: T) => void,
  ): T {
    const existing = this.entries.get(id) as InternalResourceEntry<T> | undefined;
    if (existing) {
      existing.owners.add(ownerId);
      existing.lastUsedAt = Date.now();
      return existing.resource;
    }

    const resource = factory();
    const entry: InternalResourceEntry<T> = {
      id,
      kind,
      approxBytes,
      owners: new Set([ownerId]),
      resource,
      onDispose,
      lastUsedAt: Date.now(),
    };

    this.entries.set(id, entry as InternalResourceEntry);
    return resource;
  }

  release(id: string, ownerId: string): void {
    const entry = this.entries.get(id);
    if (!entry) return;

    entry.owners.delete(ownerId);
    entry.lastUsedAt = Date.now();

    if (entry.owners.size === 0) {
      this.entries.delete(id);
      try {
        entry.onDispose(entry.resource);
      } catch {
        // Идемпотентное освобождение: ошибка dispose не должна ронять приложение
      }
    }
  }

  releaseOwner(ownerId: string): void {
    const ids = Array.from(this.entries.keys());
    for (const id of ids) {
      this.release(id, ownerId);
    }
  }

  getApproxMemoryBytes(): number {
    let total = 0;
    for (const entry of this.entries.values()) {
      total += entry.approxBytes;
    }
    return total;
  }

  disposeAll(): void {
    const entries = Array.from(this.entries.values());
    this.entries.clear();
    for (const entry of entries) {
      try {
        entry.onDispose(entry.resource);
      } catch {
        // Игнорируем повторную очистку
      }
    }
  }
}
