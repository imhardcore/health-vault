/**
 * Platform-Adapter 契约层（PLATFORM-ADAPTER-SPEC §2）。
 *
 * 本文件是「跨端稳定契约」：Web 与 Mini 各提供一套实现，domain 层只依赖此处的接口，
 * 严禁在 domain / store / UI 中直接调用 Dexie、Web Crypto、React Router、Recharts 或 wx.*。
 * 任何签名调整都必须先改 PLATFORM-ADAPTER-SPEC，再改本文件。
 */

/** 卸载订阅句柄（各 adapter 的 subscribe/onX 统一返回）。 */
export type Unsubscribe = () => void;

/** 承接 STORAGE-DESIGN §2.2 的 8 张表。 */
export type StorageTable =
  | 'vault'
  | 'members'
  | 'records'
  | 'visits'
  | 'medications'
  | 'med_doses'
  | 'metrics'
  | 'attachments';

/** 原始行：明文索引列 + payload_ct，未解密；业务对象在 domain 层 parse。 */
export interface StoredRow {
  id: string;
  [field: string]: unknown;
}

/** 索引范围（domain 层收窄后下传，adapter 不做业务判断）。 */
export interface QueryRange {
  op: '=' | '>' | '>=' | '<' | '<=' | 'between';
  value?: unknown;
  from?: unknown;
  to?: unknown;
}

/* ------------------------------------------------------------------ *
 * 2.1 IStorageAdapter
 * ------------------------------------------------------------------ */

export interface IStorageAdapter {
  put(table: StorageTable, row: StoredRow): Promise<void>;
  get<T extends StoredRow = StoredRow>(table: StorageTable, id: string): Promise<T | undefined>;
  query(table: StorageTable, index: string, range?: QueryRange): Promise<StoredRow[]>;
  remove(table: StorageTable, id: string): Promise<void>;
  subscribe(table: StorageTable, onChange: (rows: StoredRow[]) => void): Unsubscribe;
  writeFile(path: string, bytes: Uint8Array): Promise<void>;
  readFile(path: string): Promise<Uint8Array>;
  deleteFile(path: string): Promise<void>;
  transaction<T>(fn: (tx: IStorageAdapter) => Promise<T>): Promise<T>;
}

/* ------------------------------------------------------------------ *
 * 2.2 ICryptoProvider
 * ------------------------------------------------------------------ */

/** AES-GCM 输出（ciphertext 已含 16 字节 GCM tag）。 */
export interface AeadResult {
  iv: Uint8Array;
  ciphertext: Uint8Array;
}

export interface ICryptoProvider {
  randomBytes(length: number): Uint8Array;
  randomUUID(): string;
  aeadEncrypt(key: CryptoKey, plaintext: Uint8Array, aad?: Uint8Array): Promise<AeadResult>;
  aeadDecrypt(
    key: CryptoKey,
    iv: Uint8Array,
    ciphertext: Uint8Array,
    aad?: Uint8Array,
  ): Promise<Uint8Array>;
  deriveKeyPbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey>;
  deriveKeyHkdf(seed: Uint8Array, info: string): Promise<CryptoKey>;
  importAesKey(raw: Uint8Array): Promise<CryptoKey>;
  mnemonicToSeed(words: string[]): Promise<Uint8Array>;
  generateMnemonic(entropy: Uint8Array): string[];
  validateMnemonic(words: string[]): boolean;

  /**
   * 附加项（对 PLATFORM-ADAPTER-SPEC §2.2 的加法式扩展，不改动既有 11 个签名）：
   * 附件完整性校验需要明文 SHA-256（STORAGE-DESIGN §2.2 attachments.sha256、§3.2 读取校验）。
   * 声明为可选以保持向后兼容；Web 用 subtle.digest，Mini 阶段 2 用 crypto-es 实现。
   * 未实现时 domain 的附件写入会显式抛错，不做静默降级。
   */
  digestSha256?(bytes: Uint8Array): Promise<Uint8Array>;
}

/* ------------------------------------------------------------------ *
 * 2.3 IRouter
 * ------------------------------------------------------------------ */

/** 与 FRONTEND-SPEC §3.1 路径一一对应；Mini 在 app.config 声明同构路由。 */
export type RouteName =
  | 'home'
  | 'records'
  | 'recordDetail'
  | 'meds'
  | 'metrics'
  | 'members'
  | 'settings';

export interface NavigateOptions {
  replace?: boolean;
  params?: Record<string, string>;
  query?: Record<string, string>;
}

export interface RouteSnapshot {
  name: RouteName;
  params: Record<string, string>;
  query: Record<string, string>;
}

export interface IRouter {
  navigate(name: RouteName, options?: NavigateOptions): void;
  back(): void;
  currentRoute(): RouteSnapshot;
  onRouteChange(cb: (route: { name: RouteName }) => void): Unsubscribe;
}

/* ------------------------------------------------------------------ *
 * 2.4 IChart
 * ------------------------------------------------------------------ */

export interface TrendPoint {
  x: number;
  value: number;
  bad?: boolean;
}

export interface TrendSeries {
  points: TrendPoint[];
  colorVar?: string;
}

export interface TrendChartSpec {
  width: number;
  height: number;
  series: TrendSeries[];
  band?: { from: number; to: number };
  threshold?: number;
  xLabels?: string[];
  ariaLabel: string;
}

/** 跨端共用的几何结果（纯计算，不依赖平台）。 */
export interface TrendGeometry {
  linePaths: string[];
  bandRect: { x: number; y: number; w: number; h: number } | null;
  thresholdY: number | null;
  dotBad: { x: number; y: number }[];
}

export interface IChartRenderer {
  drawTrend(spec: TrendChartSpec): void;
  clear(): void;
}

export type ChartTarget = 'svg' | 'canvas';

export interface IChart {
  computeGeometry(spec: TrendChartSpec): TrendGeometry;
  createRenderer(target: ChartTarget): IChartRenderer;
}

/* ------------------------------------------------------------------ *
 * 2.5 IPlatform
 * ------------------------------------------------------------------ */

export interface WeChatLoginResult {
  code: string;
  openid?: string;
  unionid?: string;
}

export interface PaymentParams {
  timeStamp: string;
  nonceStr: string;
  package: string;
  signType: string;
  paySign: string;
}

export interface SharePayload {
  title: string;
  path: string;
  imageUrl?: string;
}

export interface IPlatform {
  readonly platform: 'web' | 'mini';
  login(): Promise<WeChatLoginResult>;
  requestPayment(params: PaymentParams): Promise<void>;
  configureShare(payload: SharePayload): void;
  onShare(cb: (payload: SharePayload) => void): Unsubscribe;
  clipboard?: { write(text: string): Promise<void> };
}

/* ------------------------------------------------------------------ *
 * 2.6 共享异常类型
 * ------------------------------------------------------------------ */

export type StorageErrorCode = 'NOT_FOUND' | 'QUOTA_EXCEEDED' | 'IO_ERROR' | 'TX_CONFLICT';
export class StorageError extends Error {
  code: StorageErrorCode;
  constructor(code: StorageErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'StorageError';
    this.code = code;
  }
}

export type CryptoErrorCode =
  | 'DERIVE_FAILED'
  | 'DECRYPT_FAILED'
  | 'INVALID_MNEMONIC'
  | 'RNG_UNAVAILABLE';
export class CryptoError extends Error {
  code: CryptoErrorCode;
  constructor(code: CryptoErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'CryptoError';
    this.code = code;
  }
}

export type RouterErrorCode = 'ROUTE_NOT_FOUND' | 'NAVIGATION_BLOCKED';
export class RouterError extends Error {
  code: RouterErrorCode;
  constructor(code: RouterErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'RouterError';
    this.code = code;
  }
}

export type ChartErrorCode = 'INVALID_SPEC' | 'RENDER_FAILED';
export class ChartError extends Error {
  code: ChartErrorCode;
  constructor(code: ChartErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'ChartError';
    this.code = code;
  }
}

export type PlatformErrorCode =
  | 'LOGIN_FAILED'
  | 'PAY_CANCELLED'
  | 'PAY_FAILED'
  | 'SHARE_DENIED'
  | 'UNSUPPORTED';
export class PlatformError extends Error {
  code: PlatformErrorCode;
  constructor(code: PlatformErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'PlatformError';
    this.code = code;
  }
}
