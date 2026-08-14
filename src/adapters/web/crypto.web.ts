/**
 * ICryptoProvider 的 Web 实现（PLATFORM-ADAPTER-SPEC §2.2 / STORAGE-DESIGN §1）。
 *
 * 原语一律来自浏览器原生 Web Crypto：AES-GCM、PBKDF2(SHA-256/SHA-512)、HKDF(SHA-256)、
 * crypto.getRandomValues、crypto.randomUUID。无第三方加密库、无自创算法。
 * 唯一例外见 ./sha256.ts（BIP39 校验位需同步摘要，已在该文件说明边界）。
 */
import type { AeadResult, ICryptoProvider } from '../types';
import { CryptoError } from '../types';
import { BIP39_INDEX, BIP39_WORDLIST } from './bip39-wordlist';
import { bs } from './bytes';
import { sha256 } from './sha256';

const utf8 = new TextEncoder();

/** GCM 推荐 IV 长度：12 字节。严禁复用（每次加密重新随机生成）。 */
const IV_BYTES = 12;
/** BIP39 seed 派生固定参数（BIP-0039）。 */
const BIP39_ITERATIONS = 2048;
const BIP39_SEED_BITS = 512;

function subtleOrThrow(): SubtleCrypto {
  const c = globalThis.crypto;
  if (!c?.subtle) {
    throw new CryptoError('RNG_UNAVAILABLE', 'Web Crypto 不可用（需 HTTPS 或 localhost 安全上下文）');
  }
  return c.subtle;
}

function normalizeWords(words: string[]): string[] {
  return words
    .join(' ')
    .normalize('NFKD')
    .toLowerCase()
    .trim()
    .split(/\s+/u)
    .filter(Boolean);
}

/** 熵 + 校验位 -> 比特串（BIP39 §生成流程 2-3）。 */
function entropyToBits(entropy: Uint8Array): string {
  const checksumBitLength = (entropy.length * 8) / 32;
  const digest = sha256(entropy);
  const entropyBits = Array.from(entropy, (b) => b.toString(2).padStart(8, '0')).join('');
  const digestBits = Array.from(digest, (b) => b.toString(2).padStart(8, '0')).join('');
  return entropyBits + digestBits.slice(0, checksumBitLength);
}

export class WebCryptoProvider implements ICryptoProvider {
  randomBytes(length: number): Uint8Array {
    const c = globalThis.crypto;
    if (!c?.getRandomValues) throw new CryptoError('RNG_UNAVAILABLE', 'getRandomValues 不可用');
    return c.getRandomValues(new Uint8Array(length));
  }

  randomUUID(): string {
    const c = globalThis.crypto;
    if (c?.randomUUID) return c.randomUUID();
    // 非安全上下文兜底：按 RFC 4122 v4 用 CSPRNG 字节手工组装
    const b = this.randomBytes(16);
    b[6] = ((b[6] ?? 0) & 0x0f) | 0x40;
    b[8] = ((b[8] ?? 0) & 0x3f) | 0x80;
    const hex = Array.from(b, (v) => v.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  async aeadEncrypt(key: CryptoKey, plaintext: Uint8Array, aad?: Uint8Array): Promise<AeadResult> {
    const iv = this.randomBytes(IV_BYTES);
    const params: AesGcmParams = aad
      ? { name: 'AES-GCM', iv: bs(iv), additionalData: bs(aad) }
      : { name: 'AES-GCM', iv: bs(iv) };
    const buffer = await subtleOrThrow().encrypt(params, key, bs(plaintext));
    return { iv, ciphertext: new Uint8Array(buffer) };
  }

  async aeadDecrypt(
    key: CryptoKey,
    iv: Uint8Array,
    ciphertext: Uint8Array,
    aad?: Uint8Array,
  ): Promise<Uint8Array> {
    const params: AesGcmParams = aad
      ? { name: 'AES-GCM', iv: bs(iv), additionalData: bs(aad) }
      : { name: 'AES-GCM', iv: bs(iv) };
    try {
      const buffer = await subtleOrThrow().decrypt(params, key, bs(ciphertext));
      return new Uint8Array(buffer);
    } catch {
      // 不透传原始异常，避免泄露密文/AAD 细节
      throw new CryptoError('DECRYPT_FAILED', 'AES-GCM 认证失败（密钥、IV 或 AAD 不匹配）');
    }
  }

  async deriveKeyPbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
    const subtle = subtleOrThrow();
    try {
      const base = await subtle.importKey('raw', utf8.encode(password.normalize('NFKC')), 'PBKDF2', false, [
        'deriveKey',
      ]);
      return await subtle.deriveKey(
        { name: 'PBKDF2', salt: bs(salt), iterations, hash: 'SHA-256' },
        base,
        { name: 'AES-GCM', length: 256 },
        false, // extractable=false：KEK 不可导出
        ['encrypt', 'decrypt'],
      );
    } catch {
      throw new CryptoError('DERIVE_FAILED', 'PBKDF2 派生失败');
    }
  }

  async deriveKeyHkdf(seed: Uint8Array, info: string): Promise<CryptoKey> {
    const subtle = subtleOrThrow();
    try {
      const base = await subtle.importKey('raw', bs(seed), 'HKDF', false, ['deriveKey']);
      return await subtle.deriveKey(
        { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: utf8.encode(info) },
        base,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt'],
      );
    } catch {
      throw new CryptoError('DERIVE_FAILED', 'HKDF 派生失败');
    }
  }

  async digestSha256(bytes: Uint8Array): Promise<Uint8Array> {
    return new Uint8Array(await subtleOrThrow().digest('SHA-256', bs(bytes)));
  }

  async importAesKey(raw: Uint8Array): Promise<CryptoKey> {
    try {
      return await subtleOrThrow().importKey('raw', bs(raw), { name: 'AES-GCM' }, false, [
        'encrypt',
        'decrypt',
      ]);
    } catch {
      throw new CryptoError('DERIVE_FAILED', 'AES 原始密钥导入失败');
    }
  }

  async mnemonicToSeed(words: string[]): Promise<Uint8Array> {
    const normalized = normalizeWords(words);
    if (!this.validateMnemonic(normalized)) {
      throw new CryptoError('INVALID_MNEMONIC', '恢复短语校验未通过');
    }
    const subtle = subtleOrThrow();
    const base = await subtle.importKey('raw', utf8.encode(normalized.join(' ')), 'PBKDF2', false, [
      'deriveBits',
    ]);
    const bits = await subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: utf8.encode('mnemonic'.normalize('NFKD')),
        iterations: BIP39_ITERATIONS,
        hash: 'SHA-512',
      },
      base,
      BIP39_SEED_BITS,
    );
    return new Uint8Array(bits);
  }

  generateMnemonic(entropy: Uint8Array): string[] {
    if (entropy.length !== 16 && entropy.length !== 32) {
      throw new CryptoError('INVALID_MNEMONIC', '熵长度须为 16 字节（12 词）或 32 字节（24 词）');
    }
    const bits = entropyToBits(entropy);
    const words: string[] = [];
    for (let i = 0; i < bits.length / 11; i += 1) {
      const index = parseInt(bits.slice(i * 11, (i + 1) * 11), 2);
      const word = BIP39_WORDLIST[index];
      if (!word) throw new CryptoError('INVALID_MNEMONIC', '词表索引越界');
      words.push(word);
    }
    return words;
  }

  validateMnemonic(words: string[]): boolean {
    const list = normalizeWords(words);
    if (list.length !== 12 && list.length !== 24) return false;

    let bits = '';
    for (const word of list) {
      const index = BIP39_INDEX.get(word);
      if (index === undefined) return false;
      bits += index.toString(2).padStart(11, '0');
    }

    const entropyBitLength = (bits.length * 32) / 33;
    const entropyBits = bits.slice(0, entropyBitLength);
    const checksumBits = bits.slice(entropyBitLength);

    const entropy = new Uint8Array(entropyBitLength / 8);
    for (let i = 0; i < entropy.length; i += 1) {
      entropy[i] = parseInt(entropyBits.slice(i * 8, i * 8 + 8), 2);
    }
    return entropyToBits(entropy).slice(entropyBitLength) === checksumBits;
  }
}

export const webCryptoProvider = new WebCryptoProvider();
