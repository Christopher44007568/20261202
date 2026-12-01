/** Base64 与规范化 JSON 工具，全部为本地同步/异步计算，无网络访问。 */

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: Uint8Array): string {
  let output = '';
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < len ? bytes[i + 1] : 0;
    const b2 = i + 2 < len ? bytes[i + 2] : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    output += BASE64_CHARS[(triplet >> 18) & 63];
    output += BASE64_CHARS[(triplet >> 12) & 63];
    output += i + 1 < len ? BASE64_CHARS[(triplet >> 6) & 63] : '=';
    output += i + 2 < len ? BASE64_CHARS[triplet & 63] : '=';
  }
  return output;
}

export function base64ToBytes(value: string): Uint8Array {
  const clean = value.replace(/[^A-Za-z0-9+/=]/g, '');
  const padIndex = clean.indexOf('=');
  const effective = padIndex === -1 ? clean : clean.slice(0, padIndex);
  const output: number[] = [];
  for (let i = 0; i < effective.length; i += 4) {
    const c0 = BASE64_CHARS.indexOf(effective[i]);
    const c1 = BASE64_CHARS.indexOf(effective[i + 1]);
    const c2 = i + 2 < effective.length ? BASE64_CHARS.indexOf(effective[i + 2]) : -1;
    const c3 = i + 3 < effective.length ? BASE64_CHARS.indexOf(effective[i + 3]) : -1;
    if (c0 < 0 || c1 < 0) {
      throw new Error('非法 Base64 内容');
    }
    const triplet = (c0 << 18) | (c1 << 12) | ((c2 < 0 ? 0 : c2) << 6) | (c3 < 0 ? 0 : c3);
    output.push((triplet >> 16) & 255);
    if (c2 >= 0) output.push((triplet >> 8) & 255);
    if (c3 >= 0) output.push(triplet & 255);
  }
  return Uint8Array.from(output);
}

/**
 * 规范化 JSON：对象键按字典序排序，保证同一逻辑对象的序列化结果稳定，
 * 供摘要与清单比较使用。
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value ?? null);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(',')}}`;
}

export function utf8Bytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

export function utf8Text(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}
