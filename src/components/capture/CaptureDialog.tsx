/**
 * CaptureDialog（PHOTO-CAPTURE-SPEC §3.1）。
 * 桌面端二维码 + 状态展示，挂在 RecordDetailPage。收到照片并识别完成后
 * （status='done'）由父组件关闭本弹窗并打开 ExtractResultCard。
 */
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
} from '../ui';
import { useCaptureStore } from '../../store/capture.store';

interface CaptureDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recordId: string;
  memberId: string;
}

export function CaptureDialog({ open, onOpenChange, recordId, memberId }: CaptureDialogProps) {
  const status = useCaptureStore((s) => s.status);
  const qrDataUrl = useCaptureStore((s) => s.qrDataUrl);
  const error = useCaptureStore((s) => s.error);
  const start = useCaptureStore((s) => s.start);
  const stop = useCaptureStore((s) => s.stop);

  function handleOpenChange(next: boolean): void {
    if (!next) stop();
    onOpenChange(next);
  }

  function handleStart(): void {
    void start(recordId, memberId);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent side="center">
        <DialogHeader>
          <DialogTitle>手机拍照录入</DialogTitle>
          <DialogDescription>
            用手机扫码打开摄像头，拍照后原图加密留存并自动识别，确认后写入档案。
          </DialogDescription>
        </DialogHeader>

        {status === 'idle' && (
          <div className="flex flex-col gap-space-4">
            <Notice tone="info" icon="camera">
              手机扫码即作为本机已解锁会话的远程摄像头，照片仅在设备间点对点传输。
            </Notice>
            <Button variant="primary" block onClick={handleStart}>
              <Icon name="camera" size={18} />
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
            <Button variant="secondary" block onClick={handleStart}>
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
      </DialogContent>
    </Dialog>
  );
}
