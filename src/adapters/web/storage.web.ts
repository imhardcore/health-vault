/**
 * IStorageAdapter 的 Web 实现（PLATFORM-ADAPTER-SPEC §2.1 / STORAGE-DESIGN §2、§3）。
 *
 * 结构化行 -> Dexie(IndexedDB)，大文件密文 -> OPFS。本文件是唯一允许 import dexie 的地方；
 * domain / store / UI 一律经 getStorage() 使用本接口。
 * 注意：本层只搬字节，不认识业务语义，也不做加解密（加解密在 domain/vault）。
 */
import Dexie, { liveQuery, type IndexableType, type Table } from 'dexie';
import type { IStorageAdapter, QueryRange, StorageTable, StoredRow, Unsubscribe } from '../types';
import { bs } from './bytes';
import { StorageError } from '../types';

/** STORAGE-DESIGN §2.3 索引定义，逐字落地。 */
const SCHEMA: Record<StorageTable, string> = {
  vault: '&id',
  members: 'id, relationship, deleted_at, rev',
  records: 'id, member_id, [member_id+kind+occurred_at], deleted_at, rev',
  visits:
    'id, member_id, [member_id+scheduled_at], [member_id+state+scheduled_at], deleted_at, rev',
  medications: 'id, member_id, [member_id+status], deleted_at, rev',
  med_doses:
    'id, medication_id, member_id, [member_id+scheduled_at], [member_id+state+scheduled_at], rev',
  metrics: 'id, member_id, [member_id+kind+measured_at], deleted_at, rev',
  attachments: 'id, member_id, record_id, deleted_at, rev',
};

export const DB_NAME = 'health-vault';
/** OPFS 根：health-vault/<vaultId>/attachments/<id>.enc（STORAGE-DESIGN §3.1，单 Vault 取常量 local）。 */
export const OPFS_ROOT = 'health-vault/local';

function toStorageError(err: unknown, fallback: 'IO_ERROR' | 'NOT_FOUND' = 'IO_ERROR'): StorageError {
  const name = (err as { name?: string } | null)?.name;
  if (name === 'QuotaExceededError') return new StorageError('QUOTA_EXCEEDED', '存储配额不足');
  if (name === 'NotFoundError') return new StorageError('NOT_FOUND', '文件或记录不存在');
  const message = err instanceof Error ? err.message : String(err);
  return new StorageError(fallback, message);
}

async function opfsRoot(): Promise<FileSystemDirectoryHandle> {
  const storage = globalThis.navigator?.storage;
  if (!storage?.getDirectory) {
    throw new StorageError('IO_ERROR', 'OPFS 不可用（需安全上下文与支持 OPFS 的浏览器）');
  }
  return storage.getDirectory();
}

async function resolveFile(
  path: string,
  create: boolean,
): Promise<{ dir: FileSystemDirectoryHandle; name: string }> {
  const segments = path.split('/').filter(Boolean);
  const name = segments.pop();
  if (!name) throw new StorageError('IO_ERROR', `非法 OPFS 路径：${path}`);
  let dir = await opfsRoot();
  for (const segment of segments) {
    dir = await dir.getDirectoryHandle(segment, { create });
  }
  return { dir, name };
}

export class WebStorageAdapter implements IStorageAdapter {
  private readonly db: Dexie;

  constructor(dbName: string = DB_NAME) {
    this.db = new Dexie(dbName);
    this.db.version(1).stores(SCHEMA);
  }

  private table(name: StorageTable): Table<StoredRow, IndexableType> {
    return this.db.table<StoredRow, IndexableType>(name);
  }

  async put(table: StorageTable, row: StoredRow): Promise<void> {
    try {
      await this.table(table).put(row);
    } catch (err) {
      throw toStorageError(err);
    }
  }

  async get<T extends StoredRow = StoredRow>(
    table: StorageTable,
    id: string,
  ): Promise<T | undefined> {
    try {
      return (await this.table(table).get(id)) as T | undefined;
    } catch (err) {
      throw toStorageError(err);
    }
  }

  async query(table: StorageTable, index: string, range?: QueryRange): Promise<StoredRow[]> {
    try {
      const t = this.table(table);
      if (!range) return await t.orderBy(index).toArray();

      const where = t.where(index);
      switch (range.op) {
        case '=':
          return await where.equals(range.value as IndexableType).toArray();
        case '>':
          return await where.above(range.value as IndexableType).toArray();
        case '>=':
          return await where.aboveOrEqual(range.value as IndexableType).toArray();
        case '<':
          return await where.below(range.value as IndexableType).toArray();
        case '<=':
          return await where.belowOrEqual(range.value as IndexableType).toArray();
        case 'between':
          return await where
            .between(range.from as IndexableType, range.to as IndexableType, true, true)
            .toArray();
        default:
          throw new StorageError('IO_ERROR', '不支持的查询操作符');
      }
    } catch (err) {
      if (err instanceof StorageError) throw err;
      throw toStorageError(err);
    }
  }

  async remove(table: StorageTable, id: string): Promise<void> {
    try {
      await this.table(table).delete(id);
    } catch (err) {
      throw toStorageError(err);
    }
  }

  subscribe(table: StorageTable, onChange: (rows: StoredRow[]) => void): Unsubscribe {
    const subscription = liveQuery(() => this.table(table).toArray()).subscribe({
      next: (rows) => onChange(rows),
      error: () => onChange([]),
    });
    return () => subscription.unsubscribe();
  }

  async writeFile(path: string, bytes: Uint8Array): Promise<void> {
    try {
      const { dir, name } = await resolveFile(path, true);
      const handle = await dir.getFileHandle(name, { create: true });
      const writable = await handle.createWritable();
      await writable.write(bs(bytes));
      await writable.close();
    } catch (err) {
      throw toStorageError(err);
    }
  }

  async readFile(path: string): Promise<Uint8Array> {
    try {
      const { dir, name } = await resolveFile(path, false);
      const handle = await dir.getFileHandle(name, { create: false });
      const file = await handle.getFile();
      return new Uint8Array(await file.arrayBuffer());
    } catch (err) {
      throw toStorageError(err, 'NOT_FOUND');
    }
  }

  async deleteFile(path: string): Promise<void> {
    try {
      const { dir, name } = await resolveFile(path, false);
      await dir.removeEntry(name);
    } catch (err) {
      const storageError = toStorageError(err, 'NOT_FOUND');
      // 幂等删除：文件已不存在视为成功
      if (storageError.code === 'NOT_FOUND') return;
      throw storageError;
    }
  }

  async transaction<T>(fn: (tx: IStorageAdapter) => Promise<T>): Promise<T> {
    try {
      return await this.db.transaction('rw', this.db.tables, async () => fn(this));
    } catch (err) {
      const name = (err as { name?: string } | null)?.name;
      if (name === 'TransactionInactiveError' || name === 'AbortError') {
        throw new StorageError('TX_CONFLICT', '事务被中止');
      }
      if (err instanceof StorageError) throw err;
      throw toStorageError(err);
    }
  }
}

export const webStorageAdapter = new WebStorageAdapter();
