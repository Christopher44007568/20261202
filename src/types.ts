export interface ImageRecord {
  id: string;
  name: string;
  width: number;
  height: number;
  mime: string;
  blob: Blob;
  createdAt: number;
  lastOpenedAt: number;
}

export interface AnnotationRecord {
  id: string;
  imageId: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  createdAt: number;
  updatedAt: number;
}

export interface BackupFile {
  version: 1;
  exportedAt: string;
  images: Array<Omit<ImageRecord, 'blob'> & { blobBase64: string }>;
  annotations: AnnotationRecord[];
}

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ToolMode = 'select' | 'draw' | 'pan';
