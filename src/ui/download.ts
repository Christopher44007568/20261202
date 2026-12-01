/** 通过浏览器本地 Blob 触发下载，不经过任何网络。 */
export function downloadBytes(fileName: string, bytes: Uint8Array, mediaType: string): void {
  const blob = new Blob([bytes], { type: mediaType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadText(fileName: string, text: string, mediaType = 'application/json'): void {
  downloadBytes(fileName, new TextEncoder().encode(text), mediaType);
}

export function readFileBytes(file: File): Promise<Uint8Array> {
  return file.arrayBuffer().then((buffer) => new Uint8Array(buffer));
}
