/**
 * LocalUploadTab（拍照上传改造 · 本机直传）。
 *
 * 不走 WebRTC P2P（跨网无 TURN 会静默挂起）。直接在本机取图：
 *  - 摄像头：getUserMedia({video:true}) → <video> 预览 → canvas 截图 → toBlob
 *  - 文件：<input type="file" accept="image/*" capture="environment">（移动端唤起相机）
 * 取图后经 FileReader 转 dataURL → analyzeDirect(dataUrl) → 写入 useCaptureStore.result，
 * 父层监听 status==='done' 关闭本弹窗并打开 ExtractResultCard 确认写库。
 */
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Button, Icon, Notice } from '../ui';
import { useCaptureStore } from '../../store/capture.store';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('读取图片失败'));
    reader.readAsDataURL(blob);
  });
}

type Mode = 'choose' | 'camera';

export function LocalUploadTab({ memberId }: { memberId: string }) {
  const analyzeDirect = useCaptureStore((s) => s.analyzeDirect);
  const status = useCaptureStore((s) => s.status);
  const storeError = useCaptureStore((s) => s.error);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<Mode>('choose');
  const [camReady, setCamReady] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // 卸载时务必释放摄像头，避免指示灯常亮
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  function stopCamera(): void {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamReady(false);
    setMode('choose');
  }

  async function openCamera(): Promise<void> {
    setLocalError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCamReady(true);
      setMode('camera');
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : '无法访问摄像头，请检查权限或改用文件选择');
    }
  }

  async function captureFromCamera(): Promise<void> {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.videoWidth === 0) {
      setLocalError('画面尚未就绪，请稍候');
      return;
    }
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setLocalError('无法读取画面');
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          setLocalError('拍照失败，请重试');
          return;
        }
        await handleBlob(blob);
      },
      'image/jpeg',
      0.9,
    );
  }

  async function handleFile(e: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = e.target.files?.[0];
    if (file) await handleBlob(file);
    // 允许重复选择同一文件
    e.target.value = '';
  }

  async function handleBlob(blob: Blob): Promise<void> {
    setLocalError(null);
    setAnalyzing(true);
    try {
      const dataUrl = await blobToDataUrl(blob);
      // analyzeDirect 内部吞掉异常并置 status='error'，成功后置 status='done'；
      // 父层据此关闭本弹窗并打开识别结果确认卡，无需在此跳转。
      await analyzeDirect(dataUrl, memberId);
    } catch {
      setLocalError('图片读取失败，请重试');
    } finally {
      setAnalyzing(false);
      stopCamera();
    }
  }

  function resetError(): void {
    setLocalError(null);
    useCaptureStore.getState().consume();
  }

  return (
    <div className="flex flex-col gap-space-4">
      {localError ? (
        <Notice
          tone="danger"
          icon="alertTriangle"
          action={
            <Button variant="ghost" size="sm" onClick={resetError}>
              重试
            </Button>
          }
        >
          {localError}
        </Notice>
      ) : null}

      {status === 'error' && !localError ? (
        <Notice
          tone="danger"
          icon="alertTriangle"
          action={
            <Button variant="ghost" size="sm" onClick={resetError}>
              重试
            </Button>
          }
        >
          {storeError ?? '识别失败，请重试'}
        </Notice>
      ) : null}

      {analyzing ? (
        <div className="flex flex-col items-center gap-space-3 py-space-6">
          <Icon name="spinner" size={28} className="animate-spin text-accent" />
          <p className="text-sm text-muted">正在识别图片内容…</p>
        </div>
      ) : mode === 'camera' ? (
        <div className="flex flex-col gap-space-3">
          <div className="relative overflow-hidden rounded-md border border-border bg-black/80">
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-64 w-full object-cover"
              aria-label="摄像头预览"
            />
            {!camReady ? (
              <div className="absolute inset-0 flex items-center justify-center text-sm text-muted">
                正在启动摄像头…
              </div>
            ) : null}
          </div>
          <canvas ref={canvasRef} className="hidden" />
          <div className="flex gap-space-2">
            <Button variant="primary" block onClick={() => void captureFromCamera()}>
              <Icon name="camera" size={18} />
              拍照
            </Button>
            <Button variant="ghost" onClick={stopCamera}>
              <Icon name="x" size={18} />
              取消
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-space-3">
          <Notice tone="info" icon="camera">
            照片仅在本地识别，不会离开本设备；确认后再写入档案。
          </Notice>
          <Button variant="primary" block onClick={() => void openCamera()}>
            <Icon name="camera" size={18} />
            打开摄像头拍照
          </Button>
          <Button variant="secondary" block onClick={() => fileRef.current?.click()}>
            <Icon name="upload" size={18} />
            从相册 / 文件选择
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => void handleFile(e)}
          />
        </div>
      )}
    </div>
  );
}
