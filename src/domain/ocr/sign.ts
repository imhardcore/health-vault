/**
 * 腾讯云 TC3-HMAC-SHA256 签名（与部署无关）。
 * 仅依赖 node:crypto，两种部署入口共用。
 */
import { createHmac, createHash } from 'node:crypto';

export const OCR_HOST = 'ocr.tencentcloudapi.com';
export const OCR_ACTION = 'ExtractDocMulti';
export const OCR_VERSION = '2018-11-19';
export const OCR_SERVICE = 'ocr';

export function sha256Hex(s: string): string {
  return createHash('sha256').update(s, 'utf8').digest('hex');
}

export function hmac(key: string | Buffer, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest();
}

export function tc3Signature(
  secretId: string,
  secretKey: string,
  payload: string,
  timestamp: number,
): string {
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
  const contentType = 'application/json; charset=utf-8';
  const hashedPayload = sha256Hex(payload);
  const credentialScope = `${date}/${OCR_SERVICE}/tc3_request`;
  const canonicalHeaders = `content-type:${contentType}\nhost:${OCR_HOST}\n`;
  const signedHeaders = 'content-type;host';
  const canonicalRequest = [
    'POST',
    '/',
    '',
    canonicalHeaders,
    signedHeaders,
    hashedPayload,
  ].join('\n');
  const stringToSign = [
    'TC3-HMAC-SHA256',
    String(timestamp),
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');
  const secretDate = hmac(`TC3${secretKey}`, date);
  const secretService = hmac(secretDate, OCR_SERVICE);
  const secretSigning = hmac(secretService, 'tc3_request');
  const signature = createHmac('sha256', secretSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');
  return `TC3-HMAC-SHA256 Credential=${secretId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
}
