import { describe, expect, it } from 'vitest';
import { base64ToBytes, bytesToBase64, canonicalJson } from './encoding';

describe('Base64 编解码', () => {
  it('对任意长度字节往返一致', () => {
    for (const size of [0, 1, 2, 3, 4, 5, 100, 333, 4096]) {
      const bytes = Uint8Array.from({ length: size }, (_, index) => index * 31 + 7);
      expect(Array.from(base64ToBytes(bytesToBase64(bytes)))).toEqual(Array.from(bytes));
    }
  });

  it('规范化 JSON 对键排序且结果稳定', () => {
    const a = canonicalJson({ b: 1, a: [2, { z: 1, y: 2 }], c: null });
    const b = canonicalJson({ c: null, a: [2, { y: 2, z: 1 }], b: 1 });
    expect(a).toBe(b);
    expect(a).toBe('{"a":[2,{"y":2,"z":1}],"b":1,"c":null}');
  });
});
