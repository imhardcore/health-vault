/**
 * MedicationsPage（RouteName='meds'，路径 /meds）——用药提醒。
 * Tabs：今日 / 全部 / 已停用（Radix Tabs 自带 role=tab + aria-selected）。
 * 状态变更走 updateRecord('medications', id, patch)：重新 Zod 校验 -> 重加密 -> 落库。
 */
import { useMemo, useState } from 'react';
import { MedRow } from '../components/cards/MedRow';
import { MedicationFormDialog } from '../components/forms/MedicationFormDialog';
import { reportWriteError } from '../components/forms/helpers';
import {
  Button,
  EmptyState,
  Icon,
  Notice,
  SkeletonList,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  pushToast,
} from '../components/ui';
import { useCurrentMemberId, useLiveRecords } from '../data/useLiveRecords';
import { updateRecord } from '../domain/repositories/records';
import type { MedicationPayload } from '../domain/schemas';
import type { DecryptedRow } from '../domain/types';
import { DAY_MS, startOfDay } from '../lib/format';

type TabValue = 'today' | 'all' | 'ended';

export default function MedicationsPage() {
  const memberId = useCurrentMemberId();
  const { data, loading, error } = useLiveRecords<MedicationPayload>('medications', memberId);
  const [tab, setTab] = useState<TabValue>('today');
  const [creating, setCreating] = useState(false);

  const groups = useMemo(() => {
    const todayEnd = startOfDay(Date.now()) + DAY_MS;
    const active = data.filter((row) => row.payload.status === 'active');
    return {
      today: active.filter((row) => row.at < todayEnd),
      all: data.filter((row) => row.payload.status !== 'ended'),
      ended: data.filter((row) => row.payload.status === 'ended'),
    };
  }, [data]);

  async function setStatus(id: string, status: MedicationPayload['status']): Promise<void> {
    try {
      await updateRecord('medications', id, { status });
      pushToast({
        variant: 'success',
        title: status === 'ended' ? '已停用' : status === 'paused' ? '已暂停' : '已恢复',
      });
    } catch (err) {
      reportWriteError(err);
    }
  }

  function renderList(rows: DecryptedRow<MedicationPayload>[], emptyTitle: string) {
    if (loading) return <SkeletonList rows={4} />;
    if (error) {
      return (
        <EmptyState
          tone="danger"
          icon="alertTriangle"
          title="用药计划读取失败"
          description="解密数据时出错，请重新解锁后再试。"
        />
      );
    }
    if (rows.length === 0) {
      return (
        <EmptyState
          icon="pill"
          title={emptyTitle}
          description="添加用药计划后，会按频次在本机提醒服药。"
          action={
            <Button variant="soft" size="sm" onClick={() => setCreating(true)} disabled={!memberId}>
              <Icon name="plus" size={16} />
              新增用药
            </Button>
          }
        />
      );
    }
    return (
      <ul className="flex flex-col gap-1">
        {rows.map((row) => {
          const ended = row.payload.status === 'ended';
          return (
            <li key={row.id} className="flex items-center gap-space-2">
              <div className="min-w-0 flex-1">
                <MedRow row={row} status={ended ? 'done' : 'todo'} />
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void setStatus(row.id, ended ? 'active' : 'ended')}
              >
                {ended ? '恢复' : '停用'}
              </Button>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className="flex flex-col gap-space-4">
      <header className="flex flex-wrap items-center gap-space-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-medium text-fg">用药提醒</h1>
          <p className="text-sm text-muted">当前成员的服药计划与执行情况</p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setCreating(true)} disabled={!memberId}>
          <Icon name="plus" size={16} />
          新增用药
        </Button>
      </header>

      <Tabs value={tab} onValueChange={(value) => setTab(value as TabValue)}>
        <TabsList>
          <TabsTrigger value="today">今日（{groups.today.length}）</TabsTrigger>
          <TabsTrigger value="all">全部（{groups.all.length}）</TabsTrigger>
          <TabsTrigger value="ended">已停用（{groups.ended.length}）</TabsTrigger>
        </TabsList>

        <div className="mt-space-3 rounded-md border border-border bg-surface p-space-3">
          <TabsContent value="today">
            {renderList(groups.today, '今天没有需要服用的药品')}
          </TabsContent>
          <TabsContent value="all">{renderList(groups.all, '还没有用药计划')}</TabsContent>
          <TabsContent value="ended">{renderList(groups.ended, '没有已停用的药品')}</TabsContent>
        </div>
      </Tabs>

      <Notice tone="info" icon="shieldCheck">
        药品名称、剂量与备注均以 AES-GCM 加密存储，明文索引只保留开始时间与状态。
      </Notice>

      <MedicationFormDialog open={creating} onOpenChange={setCreating} memberId={memberId} />
    </div>
  );
}
