import { LIBRARY_PHOTOS } from './catalog-zones';
import type { PhotoRef } from './types';

let photoSeq = 0;

/** 生成稳定可读的照片引用号，例如 IMG-A-ST-01-001 */
export function nextPhotoRef(itemCode: string, existing: PhotoRef[]): string {
  const prefix = `IMG-${itemCode.replace(/[^A-Z0-9]/g, '')}`;
  let seq = existing.length + 1;
  const used = new Set(existing.map((photo) => photo.ref));
  let ref = `${prefix}-${String(seq).padStart(3, '0')}`;
  while (used.has(ref)) {
    seq += 1;
    ref = `${prefix}-${String(seq).padStart(3, '0')}`;
  }
  photoSeq += 1;
  return ref;
}

export function makeLibraryPhoto(itemCode: string, libraryRef: string, now: number = Date.now()): PhotoRef {
  const preset = LIBRARY_PHOTOS.find((photo) => photo.ref === libraryRef) ?? LIBRARY_PHOTOS[0];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="220" viewBox="0 0 320 220">
  <rect width="320" height="220" fill="#eef2f7"/>
  <rect x="18" y="18" width="284" height="150" rx="10" fill="${preset.color}" opacity="0.18"/>
  <circle cx="250" cy="58" r="22" fill="${preset.color}" opacity="0.55"/>
  <path d="M40 150 L110 88 L158 130 L196 96 L282 150 Z" fill="${preset.color}" opacity="0.55"/>
  <text x="160" y="196" text-anchor="middle" font-family="sans-serif" font-size="15" fill="#334155">${preset.label} · ${preset.ref}</text>
</svg>`;
  return {
    id: `photo-lib-${libraryRef}-${now}-${photoSeq++}`,
    ref: nextPhotoRef(itemCode, []),
    name: preset.name,
    source: 'library',
    dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    addedAt: now,
  };
}

/** 读取并压缩上传图片为 JPEG dataURL，避免 localStorage 超限 */
export function fileToPhotoRef(file: File, itemCode: string, existing: PhotoRef[], now: number = Date.now()): Promise<PhotoRef> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('仅支持图片文件'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('图片解析失败'));
      image.onload = () => {
        const maxSide = 960;
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
        const width = Math.max(1, Math.round(image.width * scale));
        const height = Math.max(1, Math.round(image.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            id: `photo-up-${now}-${photoSeq++}`,
            ref: nextPhotoRef(itemCode, existing),
            name: file.name,
            source: 'upload',
            addedAt: now,
          });
          return;
        }
        ctx.drawImage(image, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        resolve({
          id: `photo-up-${now}-${photoSeq++}`,
          ref: nextPhotoRef(itemCode, existing),
          name: file.name,
          source: 'upload',
          dataUrl,
          addedAt: now,
        });
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/** 触发浏览器下载（汇总 JSON / 报告） */
export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
