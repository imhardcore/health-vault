/**
 * CaptureDialog（拍照上传改造）。
 *
 * 两个标签页：
 *  - 本机上传（默认，首页入口）：本地摄像头 / 文件选择，直接 analyzeDirect，不跨网、不卡死。
 *  - 手机扫码（保留，RecordDetailPage 入口）：WebRTC P2P 回传，跨网无 TURN 时由 CapturePage 兜底超时。
 *
 * 收到照片并识别完成（status='done'）后由父组件关闭本弹窗并打开 ExtractResultCard。
 */
import { useEffect, useState } from 'react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Icon,
  Notice,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '../ui';
import { useCaptureStore } from '../../store/capture.store';
import { LocalUploadTab } from './LocalUploadTab';

type TabKey = 'local' | 'qr';

interface CaptureDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 关联病历 id；首页入口传 null（仅关联成员） */
  recordId: string | null;
  /** 当前成员 id；为 null 时禁用需要写库的按钮 */
  memberId: string | null;
  /** 默认激活的标签页：首页用 'local'，病历详情页用 'qr' */
  defaultTab?: TabKey;
}

export function CaptureDialog({
  open,
  onOpenChange,
  recordId,
  memberId,
  defaultTab = 'qr',
}: CaptureDialogProps) {
  const status = useCaptureStore((s) => s.status);
  const qrDataUrl = useCaptureStore((s) => s.qrDataUrl);
  const error = useCaptureStore((s) => s.error);
  const start = useCaptureStore((s) => s.start);
  const stop = useCaptureStore((s) => s.stop);
  const [tab, setTab] = useState<TabKey>(defaultTab);

  // 每次打开重置到默认标签页，避免残留上次的 local / qr 选择
  useEffect(() => {
    if (open) setTab(defaultTab);
  }, [open, defaultTab]);

  function handleOpenChange(next: boolean): void {
    if (!next) stop();
    onOpenChange(next);
  }

  function handleStart(): void {
    if (!memberId) return;
    void start(recordId, memberId);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent side="center">
        <DialogHeader>
          <DialogTitle>拍照上传</DialogTitle>
          <DialogDescription>
            本机直接拍照或选择图片，自动识别并归档；跨设备可用手机扫码。
          </DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)}>
          <TabsList className="w-full">
            <TabsTrigger value="local" className="flex-1">
              <Icon name="camera" size={16} />
              本机上传
            </TabsTrigger>
            <TabsTrigger value="qr" className="flex-1">
              <Icon name="scan" size={16} />
              手机扫码
            </TabsTrigger>
          </TabsList>

          <TabsContent value="local">
            <LocalUploadTab memberId={memberId ?? ''} />
          </TabsContent>

          <TabsContent value="qr">
            {status === 'idle' && (
              <div className="flex flex-col gap-space-4">
                <Notice tone="info" icon="scan">
                  手机扫码即作为本机已解锁会话的远程摄像头，照片仅在设备间点对点传输。
                </Notice>
                <Button variant="primary" block onClick={handleStart} disabled={!memberId}>
                  <Icon name="scan" size={18} />
                  生成二维码
                </Button>
              </div>
            )}

            {(status === 'waiting' || status === 'receiving') && (
              <div className="flex flex-col items-center gap-space-4">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="手机扫码拍照二维码"
                    className="h-56 w-56 rounded-md border border-border bg-surface"
                  />
                ) : (
                  <Skeleton className="h-56 w-56" />
                )}
                <p className="text-center text-sm text-muted">
                  {status === 'receiving' ? '正在接收照片…' : '请用手机扫码并拍照'}
                </p>
                <Button variant="ghost" size="sm" onClick={() => stop()}>
                  <Icon name="x" size={16} />
                  取消
                </Button>
              </div>
            )}

            {status === 'error' && (
              <div className="flex flex-col gap-space-4">
                <Notice tone="danger" icon="alertTriangle">
                  {error}
                </Notice>
                <Button variant="secondary" block onClick={handleStart} disabled={!memberId}>
                  <Icon name="refresh" size={16} />
                  重新生成
                </Button>
              </div>
            )}

            {status === 'done' && (
              <Notice tone="success" icon="checkCircle">
                照片已加密留存，正在展示识别结果供确认。
              </Notice>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
