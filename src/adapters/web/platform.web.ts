/**
 * IPlatform 的 Web 实现（PLATFORM-ADAPTER-SPEC §2.5）。
 *
 * login / requestPayment / configureShare 是小程序专属能力，Web 端无对应 API：
 * 这里给出「明确失败 + Web 等价降级」，而不是静默成功，避免上层误判已登录/已支付。
 * TODO mini（阶段 2）：以 wx.login / wx.requestPayment / onShareAppMessage 落地同一接口。
 */
import type {
  IPlatform,
  PaymentParams,
  SharePayload,
  Unsubscribe,
  WeChatLoginResult,
} from '../types';
import { PlatformError } from '../types';

export class WebPlatform implements IPlatform {
  readonly platform = 'web' as const;

  private sharePayload: SharePayload | null = null;
  private readonly shareListeners = new Set<(payload: SharePayload) => void>();

  /**
   * Web 端无微信登录态。本地优先架构下 Vault 即身份，返回匿名标识而非抛错，
   * 便于上层用 platform === 'web' 走「无账号模式」。
   * TODO mini：替换为 wx.login() 换取 code，再交云函数换 openid。
   */
  async login(): Promise<WeChatLoginResult> {
    return { code: 'web-anonymous' };
  }

  /**
   * Web 端不提供支付通道（MVP 无 Web 收银台）。
   * TODO mini：wx.requestPayment(params)，params 由云函数下单后下发。
   */
  async requestPayment(_params: PaymentParams): Promise<void> {
    throw new PlatformError('UNSUPPORTED', 'Web 端未接入支付；请在微信小程序端发起支付');
  }

  /**
   * Web 端无分享卡片，改为登记分享内容，由 UI 降级为「复制链接」。
   * TODO mini：onShareAppMessage 返回 {title, path, imageUrl}。
   */
  configureShare(payload: SharePayload): void {
    this.sharePayload = payload;
  }

  onShare(cb: (payload: SharePayload) => void): Unsubscribe {
    this.shareListeners.add(cb);
    return () => {
      this.shareListeners.delete(cb);
    };
  }

  /** Web 降级分享：复制链接并广播给订阅者（对齐 §2.5「复制链接代替分享卡片」）。 */
  async shareByCopyLink(): Promise<void> {
    const payload = this.sharePayload;
    if (!payload) throw new PlatformError('SHARE_DENIED', '未调用 configureShare 登记分享内容');
    const origin = globalThis.location?.origin ?? '';
    await this.clipboard.write(`${payload.title} ${origin}${payload.path}`);
    for (const listener of this.shareListeners) listener(payload);
  }

  readonly clipboard = {
    async write(text: string): Promise<void> {
      const api = globalThis.navigator?.clipboard;
      if (!api?.writeText) throw new PlatformError('UNSUPPORTED', '当前环境不支持剪贴板写入');
      await api.writeText(text);
    },
  };
}

export const webPlatform = new WebPlatform();
