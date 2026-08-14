/**
 * useLiveRecords(domain, memberId)（STORAGE-DESIGN §6.2 / FRONTEND-SPEC §6.2）。
 *
 * 内部：repository 订阅表变更 -> queryRecords（先明文索引收窄，再逐行解密）-> {data, loading, error}。
 * 组件不碰 Dexie / crypto；未解锁时本 hook 不发起查询（由 LockGate 拦截，此处再兜一层）。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { VaultError } from '../domain/errors';
import { queryRecords, subscribeDomain } from '../domain/repositories/records';
import type { DecryptedRow, QueryFilter, RecordDomain } from '../domain/types';
import { useVaultStore } from '../store/vault.store';

export interface LiveRecordsResult<P = Record<string, unknown>> {
  data: DecryptedRow<P>[];
  loading: boolean;
  error: VaultError | null;
  /** 手动重查（写入后 liveQuery 会自动触发，通常无需调用） */
  refresh: () => void;
}

export type LiveRecordsOptions = Omit<QueryFilter, 'domain' | 'memberId'>;

export function useLiveRecords<P = Record<string, unknown>>(
  domain: RecordDomain,
  memberId: string | null,
  options: LiveRecordsOptions = {},
): LiveRecordsResult<P> {
  const status = useVaultStore((s) => s.status);
  const [data, setData] = useState<DecryptedRow<P>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<VaultError | null>(null);
  const [tick, setTick] = useState(0);

  // options 是字面量对象，逐字段做依赖，避免每次渲染都重订阅
  const { fromAt, toAt, state, kind, limit } = options;
  const filter = useMemo<LiveRecordsOptions>(
    () => ({ fromAt, toAt, state, kind, limit }),
    [fromAt, toAt, state, kind, limit],
  );

  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (status !== 'unlocked' || !memberId) {
      setData([]);
      setLoading(status === 'unlocking');
      return;
    }

    let cancelled = false;
    const run = async () => {
      setLoading(true);
      try {
        const rows = await queryRecords({ domain, memberId, ...filter });
        if (cancelled || !aliveRef.current) return;
        setData(rows as DecryptedRow<P>[]);
        setError(null);
      } catch (err) {
        if (cancelled || !aliveRef.current) return;
        setData([]);
        setError(err instanceof VaultError ? err : new VaultError('DECRYPT_FAILED', String(err)));
      } finally {
        if (!cancelled && aliveRef.current) setLoading(false);
      }
    };

    void run();
    // 表级变更（含其它标签页写入）触发重查
    const unsubscribe = subscribeDomain(domain, () => {
      void run();
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [domain, memberId, filter, status, tick]);

  return { data, loading, error, refresh };
}

/** 当前成员 id 的快捷读取（页面常用）。 */
export function useCurrentMemberId(): string | null {
  return useVaultStore((s) => s.currentMemberId);
}
