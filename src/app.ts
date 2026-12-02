import { html, LitElement, nothing, type PropertyValues } from 'lit';
import { unsafeSVG } from 'lit/directives/unsafe-svg.js';
import { appStyles } from './styles';
import {
  clientToImage,
  clamp,
  fitScale,
  normalizeRect,
  percentage,
  roundTo,
} from './geometry';
import { createSample, SAMPLE_NAME } from './sample';
import {
  createBackup,
  deleteAnnotation,
  deleteImage,
  getSetting,
  importBackup,
  listAllAnnotations,
  listAnnotations,
  listImages,
  makeId,
  saveAnnotation,
  saveImage,
  setSetting,
  touchImage,
} from './storage';
import type {
  AnnotationRecord,
  BackupFile,
  ImageRecord,
  Point,
  Rect,
  ToolMode,
} from './types';

const ANNOTATION_COLORS = [
  '#e5484d',
  '#3b6cf6',
  '#8b5cf6',
  '#1c8b5a',
  '#ea580c',
  '#0f766e',
  '#be185d',
  '#2563eb',
];

type DragState =
  | {
      kind: 'draw';
      start: Point;
      current: Point;
      pointerId: number;
    }
  | {
      kind: 'pan';
      clientX: number;
      clientY: number;
      panX: number;
      panY: number;
      pointerId: number;
    }
  | {
      kind: 'move';
      clientX: number;
      clientY: number;
      originX: number;
      originY: number;
      annotationId: string;
      pointerId: number;
    };

interface ExposedState {
  currentImageId: string | null;
  images: Array<{ id: string; name: string; width: number; height: number }>;
  annotations: AnnotationRecord[];
  scale: number;
  fitMode: boolean;
  tool: ToolMode;
}

export class ImageAnnotatorApp extends LitElement {
  static styles = appStyles;

  static properties = {
    images: { state: true },
    annotations: { state: true },
    currentImageId: { state: true },
    selectedAnnotationId: { state: true },
    tool: { state: true },
    scale: { state: true },
    fitMode: { state: true },
    panX: { state: true },
    panY: { state: true },
    viewportWidth: { state: true },
    viewportHeight: { state: true },
    ready: { state: true },
    draftRect: { state: true },
    toast: { state: true },
    saveState: { state: true },
    sidebarOpen: { state: true },
    annotationCounts: { state: true },
    cursorPoint: { state: true },
  };

  images: ImageRecord[] = [];
  annotations: AnnotationRecord[] = [];
  currentImageId: string | null = null;
  selectedAnnotationId: string | null = null;
  tool: ToolMode = 'draw';
  scale = 1;
  fitMode = true;
  panX = 0;
  panY = 0;
  viewportWidth = 0;
  viewportHeight = 0;
  ready = false;
  draftRect: Rect | null = null;
  toast = '';
  saveState: 'saved' | 'saving' = 'saved';
  sidebarOpen = true;
  annotationCounts: Record<string, number> = {};
  cursorPoint: Point | null = null;

  private objectUrls = new Map<string, string>();
  private drag: DragState | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private toastTimer = 0;
  private saveTimers = new Map<string, number>();
  private pendingSaves = 0;

  connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('pagehide', this.flushAllSaves);
    void this.restoreWorkspace();
  }

  disconnectedCallback(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('pagehide', this.flushAllSaves);
    this.resizeObserver?.disconnect();
    for (const timer of this.saveTimers.values()) window.clearTimeout(timer);
    for (const url of this.objectUrls.values()) URL.revokeObjectURL(url);
    this.saveTimers.clear();
    this.objectUrls.clear();
    super.disconnectedCallback();
  }

  protected firstUpdated(_changed: PropertyValues): void {
    const viewport = this.viewportElement();
    if (viewport) {
      this.resizeObserver = new ResizeObserver(() => this.measureViewport());
      this.resizeObserver.observe(viewport);
      this.measureViewport();
    }
  }

  protected updated(changed: PropertyValues): void {
    if (changed.has('currentImageId') || changed.has('ready')) {
      this.attachViewportObserver();
    }
  }

  get currentImage(): ImageRecord | undefined {
    return this.images.find((image) => image.id === this.currentImageId);
  }

  get selectedAnnotation(): AnnotationRecord | undefined {
    return this.annotations.find(
      (annotation) => annotation.id === this.selectedAnnotationId,
    );
  }

  get currentImageUrl(): string {
    return this.currentImageId
      ? (this.objectUrls.get(this.currentImageId) ?? '')
      : '';
  }

  get displayWidth(): number {
    return (this.currentImage?.width ?? 0) * this.scale;
  }

  get displayHeight(): number {
    return (this.currentImage?.height ?? 0) * this.scale;
  }

  private viewportElement(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>('.canvas-viewport');
  }

  private surfaceElement(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>('.image-surface');
  }

  private attachViewportObserver(): void {
    const viewport = this.viewportElement();
    if (!viewport || !this.resizeObserver) return;
    this.resizeObserver.disconnect();
    this.resizeObserver.observe(viewport);
    this.measureViewport();
  }

  private measureViewport(): void {
    const viewport = this.viewportElement();
    if (!viewport) return;
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;
    if (
      width > 0 &&
      height > 0 &&
      (width !== this.viewportWidth || height !== this.viewportHeight)
    ) {
      this.viewportWidth = width;
      this.viewportHeight = height;
      if (this.fitMode) this.fitToViewport();
    }
  }

  private async restoreWorkspace(): Promise<void> {
    try {
      const images = await listImages();
      this.objectUrls.clear();
      for (const image of images) {
        this.objectUrls.set(image.id, URL.createObjectURL(image.blob));
      }
      this.images = images;
      const savedId = await getSetting<string>('currentImageId');
      const selected =
        images.find((image) => image.id === savedId) ??
        [...images].sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)[0];
      if (selected) {
        this.currentImageId = selected.id;
        this.dataset.currentImageId = selected.id;
        this.annotations = await listAnnotations(selected.id);
      }
      await this.refreshAnnotationCounts();
      this.ready = true;
      await this.updateComplete;
      this.measureViewport();
      this.fitToViewport();
    } catch (error) {
      this.ready = true;
      this.showToast(
        error instanceof Error ? error.message : '本地数据恢复失败',
      );
    }
  }

  async setCurrentImage(id: string): Promise<void> {
    if (id === this.currentImageId) return;
    const image = this.images.find((item) => item.id === id);
    if (!image) return;
    this.currentImageId = id;
    this.dataset.currentImageId = id;
    this.selectedAnnotationId = null;
    this.annotations = await listAnnotations(id);
    this.fitMode = true;
    await setSetting('currentImageId', id);
    await touchImage(id);
    await this.updateComplete;
    this.fitToViewport();
  }

  private fitToViewport(): void {
    const image = this.currentImage;
    const viewport = this.viewportElement();
    if (!image || !viewport) return;
    const width = viewport.clientWidth || this.viewportWidth;
    const height = viewport.clientHeight || this.viewportHeight;
    if (width <= 0 || height <= 0) return;
    this.scale = fitScale(image.width, image.height, width, height);
    this.panX = (width - image.width * this.scale) / 2;
    this.panY = (height - image.height * this.scale) / 2;
    this.fitMode = true;
  }

  fit(): void {
    this.fitToViewport();
  }

  actualSize(): void {
    const image = this.currentImage;
    const viewport = this.viewportElement();
    if (!image || !viewport) return;
    this.scale = 1;
    this.panX = (viewport.clientWidth - image.width) / 2;
    this.panY = (viewport.clientHeight - image.height) / 2;
    this.fitMode = false;
  }

  setZoom(value: number, anchor?: Point): void {
    const image = this.currentImage;
    const viewport = this.viewportElement();
    if (!image || !viewport) return;
    const nextScale = clamp(value, 0.05, 16);
    const anchorX = anchor?.x ?? viewport.clientWidth / 2;
    const anchorY = anchor?.y ?? viewport.clientHeight / 2;
    const sourceX = (anchorX - this.panX) / this.scale;
    const sourceY = (anchorY - this.panY) / this.scale;
    this.scale = nextScale;
    this.panX = anchorX - sourceX * nextScale;
    this.panY = anchorY - sourceY * nextScale;
    this.fitMode = false;
  }

  zoomIn(): void {
    this.setZoom(this.scale * 1.25);
  }

  zoomOut(): void {
    this.setZoom(this.scale / 1.25);
  }

  getState(): ExposedState {
    return {
      currentImageId: this.currentImageId,
      images: this.images.map(({ id, name, width, height }) => ({
        id,
        name,
        width,
        height,
      })),
      annotations: this.annotations.map((annotation) => ({ ...annotation })),
      scale: this.scale,
      fitMode: this.fitMode,
      tool: this.tool,
    };
  }

  private showToast(message: string): void {
    this.toast = message;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toast = '';
    }, 3200);
  }

  private selectTool(tool: ToolMode): void {
    this.tool = tool;
    this.draftRect = null;
  }

  private async onFilesSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    await this.loadFiles(files);
  }

  private async loadFiles(files: File[]): Promise<void> {
    let lastId: string | null = null;
    let loaded = 0;
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const bitmap = await createImageBitmap(file);
        const now = Date.now();
        const image: ImageRecord = {
          id: makeId('img'),
          name: file.name || `image-${now}.png`,
          width: bitmap.width,
          height: bitmap.height,
          mime: file.type || 'image/png',
          blob: file,
          createdAt: now,
          lastOpenedAt: now,
        };
        bitmap.close();
        await saveImage(image);
        this.objectUrls.set(image.id, URL.createObjectURL(file));
        this.images = [...this.images, image];
        lastId = image.id;
        loaded += 1;
      } catch {
        this.showToast(`无法读取图片：${file.name}`);
      }
    }
    if (lastId) {
      await this.setCurrentImage(lastId);
      this.showToast(`已在本地加载 ${loaded} 张图片`);
    }
  }

  private async seedSample(): Promise<void> {
    try {
      const existing = this.images.find((image) => image.name === SAMPLE_NAME);
      if (existing) {
        await this.setCurrentImage(existing.id);
        this.showToast('已打开内置示例');
        return;
      }
      const sample = await createSample();
      await saveImage(sample.image);
      for (const annotation of sample.annotations) {
        await saveAnnotation(annotation);
      }
      this.objectUrls.set(
        sample.image.id,
        URL.createObjectURL(sample.image.blob),
      );
      this.images = [...this.images, sample.image];
      await this.setCurrentImage(sample.image.id);
      await this.refreshAnnotationCounts();
      this.showToast('已载入内置示例与 5 个批注');
    } catch (error) {
      this.showToast(error instanceof Error ? error.message : '示例载入失败');
    }
  }

  private pointFromPointer(event: PointerEvent): Point {
    const image = this.currentImage;
    const surface = this.surfaceElement();
    if (!image || !surface) return { x: 0, y: 0 };
    const point = clientToImage(
      event.clientX,
      event.clientY,
      surface.getBoundingClientRect(),
      image.width,
      image.height,
    );
    return {
      x: clamp(point.x, 0, image.width),
      y: clamp(point.y, 0, image.height),
    };
  }

  private onPointerDown(event: PointerEvent): void {
    const image = this.currentImage;
    const viewport = this.viewportElement();
    const surface = this.surfaceElement();
    if (!image || !viewport || !surface) return;
    if (event.button !== 0 && event.button !== 1) return;

    const target = event.target as Element;

    if (event.button === 1 || this.tool === 'pan') {
      event.preventDefault();
      this.drag = {
        kind: 'pan',
        clientX: event.clientX,
        clientY: event.clientY,
        panX: this.panX,
        panY: this.panY,
        pointerId: event.pointerId,
      };
      viewport.setPointerCapture(event.pointerId);
      return;
    }

    if (this.tool === 'draw') {
      if (!target.closest('.image-surface')) return;
      event.preventDefault();
      const point = this.pointFromPointer(event);
      this.drag = {
        kind: 'draw',
        start: point,
        current: point,
        pointerId: event.pointerId,
      };
      this.draftRect = { x: point.x, y: point.y, width: 0, height: 0 };
      surface.setPointerCapture(event.pointerId);
      return;
    }

    const annotationElement = target.closest<HTMLElement>('[data-annotation-id]');
    if (!annotationElement) {
      this.selectedAnnotationId = null;
      return;
    }
    const annotationId = annotationElement.dataset.annotationId;
    const annotation = this.annotations.find((item) => item.id === annotationId);
    if (!annotation) return;
    this.selectedAnnotationId = annotation.id;
    this.drag = {
      kind: 'move',
      clientX: event.clientX,
      clientY: event.clientY,
      originX: annotation.x,
      originY: annotation.y,
      annotationId: annotation.id,
      pointerId: event.pointerId,
    };
    surface.setPointerCapture(event.pointerId);
  }

  private onPointerMove(event: PointerEvent): void {
    const drag = this.drag;
    const image = this.currentImage;
    if (!image) return;
    this.cursorPoint = this.pointFromPointer(event);
    if (!drag || drag.pointerId !== event.pointerId) return;

    if (drag.kind === 'draw') {
      const point = this.pointFromPointer(event);
      drag.current = point;
      this.draftRect = normalizeRect({
        x: drag.start.x,
        y: drag.start.y,
        width: point.x - drag.start.x,
        height: point.y - drag.start.y,
      });
      return;
    }

    if (drag.kind === 'pan') {
      this.panX = drag.panX + event.clientX - drag.clientX;
      this.panY = drag.panY + event.clientY - drag.clientY;
      return;
    }

    const annotation = this.annotations.find(
      (item) => item.id === drag.annotationId,
    );
    if (!annotation) return;
    const nextX = clamp(
      drag.originX + (event.clientX - drag.clientX) / this.scale,
      0,
      Math.max(0, image.width - annotation.width),
    );
    const nextY = clamp(
      drag.originY + (event.clientY - drag.clientY) / this.scale,
      0,
      Math.max(0, image.height - annotation.height),
    );
    const moved: AnnotationRecord = {
      ...annotation,
      x: roundTo(nextX),
      y: roundTo(nextY),
      updatedAt: Date.now(),
    };
    this.replaceAnnotation(moved);
  }

  private onPointerUp(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    this.drag = null;

    if (drag.kind === 'draw') {
      const rect = this.draftRect;
      this.draftRect = null;
      if (rect && rect.width >= 2 && rect.height >= 2) {
        this.createAnnotation(rect);
      }
      return;
    }
    if (drag.kind === 'move') {
      const moved = this.annotations.find(
        (annotation) => annotation.id === drag.annotationId,
      );
      if (moved) this.queueAnnotationSave(moved, 0);
    }
  }

  private onPointerCancel(): void {
    this.drag = null;
    this.draftRect = null;
  }

  private createAnnotation(rect: Rect): void {
    const image = this.currentImage;
    if (!image) return;
    const now = Date.now();
    const annotation: AnnotationRecord = {
      id: makeId('ann'),
      imageId: image.id,
      label: `批注 ${this.annotations.length + 1}`,
      x: roundTo(clamp(rect.x, 0, image.width)),
      y: roundTo(clamp(rect.y, 0, image.height)),
      width: roundTo(Math.min(rect.width, image.width - rect.x)),
      height: roundTo(Math.min(rect.height, image.height - rect.y)),
      color: ANNOTATION_COLORS[this.annotations.length % ANNOTATION_COLORS.length],
      createdAt: now,
      updatedAt: now,
    };
    this.annotations = [...this.annotations, annotation];
    this.annotationCounts = {
      ...this.annotationCounts,
      [image.id]: (this.annotationCounts[image.id] ?? 0) + 1,
    };
    this.selectedAnnotationId = annotation.id;
    this.queueAnnotationSave(annotation, 0);
  }

  private replaceAnnotation(annotation: AnnotationRecord): void {
    this.annotations = this.annotations.map((item) =>
      item.id === annotation.id ? annotation : item,
    );
  }

  private updateAnnotationField(
    annotationId: string,
    field: 'label' | 'x' | 'y' | 'width' | 'height',
    rawValue: string,
  ): void {
    const annotation = this.annotations.find((item) => item.id === annotationId);
    const image = this.currentImage;
    if (!annotation || !image) return;

    let next: AnnotationRecord;
    if (field === 'label') {
      next = { ...annotation, label: rawValue, updatedAt: Date.now() };
    } else {
      const parsed = Number(rawValue);
      if (!Number.isFinite(parsed)) return;
      const value = Math.max(field === 'width' || field === 'height' ? 0.1 : 0, parsed);
      if (field === 'x') {
        next = {
          ...annotation,
          x: roundTo(clamp(value, 0, image.width - annotation.width)),
          updatedAt: Date.now(),
        };
      } else if (field === 'y') {
        next = {
          ...annotation,
          y: roundTo(clamp(value, 0, image.height - annotation.height)),
          updatedAt: Date.now(),
        };
      } else if (field === 'width') {
        next = {
          ...annotation,
          width: roundTo(clamp(value, 0.1, image.width - annotation.x)),
          updatedAt: Date.now(),
        };
      } else {
        next = {
          ...annotation,
          height: roundTo(clamp(value, 0.1, image.height - annotation.y)),
          updatedAt: Date.now(),
        };
      }
    }
    this.replaceAnnotation(next);
    this.queueAnnotationSave(next, 0);
  }

  private queueAnnotationSave(
    annotation: AnnotationRecord,
    delay = 120,
  ): void {
    const currentTimer = this.saveTimers.get(annotation.id);
    if (currentTimer) window.clearTimeout(currentTimer);
    this.saveState = 'saving';
    this.pendingSaves += 1;
    const write = async () => {
      this.saveTimers.delete(annotation.id);
      try {
        await saveAnnotation(annotation);
      } catch {
        this.showToast('批注保存失败，请检查浏览器本地存储权限');
      } finally {
        this.pendingSaves = Math.max(0, this.pendingSaves - 1);
        if (!this.saveTimers.size && this.pendingSaves === 0) {
          this.saveState = 'saved';
        }
      }
    };
    if (delay <= 0) {
      void write();
      return;
    }
    const timer = window.setTimeout(write, delay);
    this.saveTimers.set(annotation.id, timer);
  }

  private flushAllSaves = (): void => {
    for (const annotation of this.annotations) {
      void saveAnnotation(annotation);
    }
  };

  private async removeAnnotation(annotationId: string): Promise<void> {
    const annotation = this.annotations.find((item) => item.id === annotationId);
    if (!annotation) return;
    await deleteAnnotation(annotationId);
    this.annotations = this.annotations.filter((item) => item.id !== annotationId);
    this.annotationCounts = {
      ...this.annotationCounts,
      [annotation.imageId]: Math.max(
        0,
        (this.annotationCounts[annotation.imageId] ?? 1) - 1,
      ),
    };
    if (this.selectedAnnotationId === annotationId) {
      this.selectedAnnotationId = null;
    }
  }

  private async removeImage(imageId: string): Promise<void> {
    const index = this.images.findIndex((image) => image.id === imageId);
    const image = this.images[index];
    if (!image) return;
    const wasCurrent = imageId === this.currentImageId;
    await deleteImage(imageId);
    const url = this.objectUrls.get(imageId);
    if (url) URL.revokeObjectURL(url);
    this.objectUrls.delete(imageId);
    const remaining = this.images.filter((item) => item.id !== imageId);
    this.images = remaining;

    if (wasCurrent) {
      const next = remaining[Math.min(index, remaining.length - 1)];
      this.currentImageId = null;
      this.annotations = [];
      this.selectedAnnotationId = null;
      if (next) await this.setCurrentImage(next.id);
    }
    this.showToast(`已删除图片「${image.name}」，其他图片批注保持不变`);
  }

  private async exportBackup(): Promise<void> {
    try {
      const backup = await createBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const date = new Date().toISOString().slice(0, 10);
      anchor.href = url;
      anchor.download = `offline-image-annotations-${date}.json`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.showToast('备份已导出到本机');
    } catch (error) {
      this.showToast(error instanceof Error ? error.message : '备份导出失败');
    }
  }

  private async onImportSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as BackupFile;
      const result = await importBackup(parsed);
      await this.reloadImagesFromStorage();
      this.showToast(
        `已导入 ${result.images} 张图片与 ${result.annotations} 个批注`,
      );
    } catch (error) {
      this.showToast(error instanceof Error ? error.message : '备份导入失败');
    }
  }

  private async reloadImagesFromStorage(): Promise<void> {
    const images = await listImages();
    for (const [id, url] of this.objectUrls) {
      if (!images.some((image) => image.id === id)) {
        URL.revokeObjectURL(url);
        this.objectUrls.delete(id);
      }
    }
    for (const image of images) {
      if (!this.objectUrls.has(image.id)) {
        this.objectUrls.set(image.id, URL.createObjectURL(image.blob));
      }
    }
    this.images = images;
    if (this.currentImageId) {
      this.annotations = await listAnnotations(this.currentImageId);
    }
    await this.refreshAnnotationCounts();
    if (!this.currentImageId && this.images.length) {
      await this.setCurrentImage(this.images[0].id);
    }
  }

  private async refreshAnnotationCounts(): Promise<void> {
    const all = await listAllAnnotations();
    const counts: Record<string, number> = {};
    for (const annotation of all) {
      counts[annotation.imageId] = (counts[annotation.imageId] ?? 0) + 1;
    }
    this.annotationCounts = counts;
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    const target = event.target as HTMLElement | null;
    if (
      target?.matches('input, textarea, select') ||
      target?.isContentEditable
    ) {
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void this.exportBackup();
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 'v') this.selectTool('select');
    else if (key === 'd') this.selectTool('draw');
    else if (key === 'h') this.selectTool('pan');
    else if (key === 'f') this.fit();
    else if (event.key === 'Delete' || event.key === 'Backspace') {
      if (this.selectedAnnotationId) {
        event.preventDefault();
        void this.removeAnnotation(this.selectedAnnotationId);
      }
    }
  };

  private onZoomInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const raw = input.value.trim();
    const parsed = Number.parseFloat(raw);
    if (!Number.isFinite(parsed)) {
      input.value = percentage(this.scale);
      return;
    }
    const value = raw.includes('%') || parsed > 16 ? parsed / 100 : parsed;
    this.setZoom(value);
    input.value = percentage(this.scale);
  }

  private openImagePicker(): void {
    this.renderRoot
      .querySelector<HTMLInputElement>('#image-upload')
      ?.click();
  }

  private openBackupPicker(): void {
    this.renderRoot
      .querySelector<HTMLInputElement>('#backup-import')
      ?.click();
  }

  private onWheel(event: WheelEvent): void {
    if (!this.currentImage) return;
    event.preventDefault();
    const viewport = this.viewportElement();
    if (!viewport) return;
    const rect = viewport.getBoundingClientRect();
    const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15;
    this.setZoom(this.scale * factor, {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    });
  }

  protected render() {
    return html`
      <div class="app-shell">
        ${this.renderToolbar()} ${this.renderWorkspace()} ${this.renderStatus()}
      </div>
      <input
        class="visually-hidden"
        id="image-upload"
        name="image-upload"
        type="file"
        accept="image/*"
        multiple
        tabindex="-1"
        aria-hidden="true"
        @change=${this.onFilesSelected}
      />
      <input
        class="visually-hidden"
        id="backup-import"
        name="backup-import"
        type="file"
        accept="application/json,.json"
        tabindex="-1"
        aria-hidden="true"
        @change=${this.onImportSelected}
      />
    `;
  }

  private renderToolbar() {
    return html`
      <header class="toolbar">
        <div class="brand">
          <div class="brand-mark" aria-hidden="true">${this.icon('image')}</div>
          <div class="brand-copy">
            <h1>离线图像批注器</h1>
            <p>Lit + TypeScript · 坐标校正</p>
          </div>
        </div>

        <div class="toolbar-actions">
          <button
            class="action-button primary"
            @click=${this.openImagePicker}
          >
            ${this.icon('plus')}<span>加载图片</span>
          </button>
          <button class="action-button" @click=${this.seedSample}>
            内置示例
          </button>

          <div class="tool-group" role="group" aria-label="工具">
            <button
              class="tool-button ${this.tool === 'select' ? 'active' : ''}"
              aria-pressed=${this.tool === 'select'}
              title="选择 (V)"
              @click=${() => this.selectTool('select')}
            >
              ${this.icon('cursor')}<span>选择</span>
            </button>
            <button
              class="tool-button ${this.tool === 'draw' ? 'active' : ''}"
              aria-pressed=${this.tool === 'draw'}
              title="画框 (D)"
              @click=${() => this.selectTool('draw')}
            >
              ${this.icon('draw')}<span>画框</span>
            </button>
            <button
              class="tool-button ${this.tool === 'pan' ? 'active' : ''}"
              aria-pressed=${this.tool === 'pan'}
              title="平移 (H)"
              @click=${() => this.selectTool('pan')}
            >
              ${this.icon('pan')}<span>平移</span>
            </button>
          </div>

          <div class="zoom-group" role="group" aria-label="缩放">
            <button
              class="square-button"
              aria-label="缩小"
              title="缩小"
              @click=${this.zoomOut}
            >
              −
            </button>
            <input
              class="zoom-readout"
              aria-label="缩放比例"
              title="输入 1.5、150% 或百分比"
              .value=${percentage(this.scale)}
              @focus=${(event: FocusEvent) =>
                (event.target as HTMLInputElement).select()}
              @change=${this.onZoomInput}
            />
            <button
              class="square-button"
              aria-label="放大"
              title="放大"
              @click=${this.zoomIn}
            >
              +
            </button>
          </div>

          <button class="action-button compact" title="适应窗口 (F)" @click=${this.fit}>
            适应
          </button>
          <button class="action-button compact" title="原始尺寸" @click=${this.actualSize}>
            1:1
          </button>
          <button class="action-button" @click=${this.exportBackup}>
            导出备份
          </button>
          <button class="action-button" @click=${this.openBackupPicker}>
            导入备份
          </button>
        </div>
      </header>
    `;
  }

  private renderWorkspace() {
    return html`
      <main class="workspace">
        <aside class="left-rail">
          ${this.renderLibrary()} ${this.renderAnnotationPanel()}
        </aside>
        ${this.renderCanvas()}
      </main>
    `;
  }

  private renderLibrary() {
    return html`
      <section class="panel library-panel" aria-label="图片库">
        <div class="panel-heading">
          <div class="panel-title">
            <h2>图片库</h2>
            <span class="count-badge">${this.images.length}</span>
          </div>
          <button class="small-button" @click=${this.openImagePicker}>
            ${this.icon('plus')}<span>添加</span>
          </button>
        </div>
        <p class="panel-note">
          图片仅保存在本机 IndexedDB，删除单张图片不会影响其他图片的批注。
        </p>

        <div class="image-list">
          ${this.images.length
            ? this.images.map((image) => this.renderImageItem(image))
            : html`
                <div class="library-empty">
                  还没有本地图片。点击“加载图片”或打开内置示例。
                </div>
              `}
        </div>
      </section>
    `;
  }

  private renderImageItem(image: ImageRecord) {
    const selected = image.id === this.currentImageId;
    const count = this.annotationCounts[image.id] ?? 0;
    return html`
      <article
        class="image-item ${selected ? 'selected' : ''}"
        data-library-id=${image.id}
        role="button"
        tabindex="0"
        aria-current=${selected ? 'true' : 'false'}
        aria-label="打开 ${image.name}"
        @click=${() => void this.setCurrentImage(image.id)}
        @keydown=${(event: KeyboardEvent) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            void this.setCurrentImage(image.id);
          }
        }}
      >
        <img
          class="image-thumbnail"
          src=${this.objectUrls.get(image.id) ?? ''}
          alt=""
          draggable="false"
        />
        <div class="image-meta">
          <strong title=${image.name}>${image.name}</strong>
          <span>${image.width} × ${image.height} · ${count} 个批注</span>
        </div>
        <button
          class="icon-button danger"
          title="删除 ${image.name}"
          aria-label="删除 ${image.name}"
          @click=${(event: Event) => {
            event.stopPropagation();
            void this.removeImage(image.id);
          }}
        >
          ${this.icon('trash')}
        </button>
      </article>
    `;
  }

  private renderAnnotationPanel() {
    const image = this.currentImage;
    return html`
      <section class="panel annotation-panel" aria-label="批注框">
        <div class="panel-heading">
          <div class="panel-title">
            <h2>批注框</h2>
            <span class="count-badge">${this.annotations.length}</span>
          </div>
          <button
            class="small-button"
            ?disabled=${!image}
            @click=${() => this.selectTool('draw')}
          >
            ${this.icon('plus')}<span>画框</span>
          </button>
        </div>

        ${!image
          ? html`<p class="panel-empty">先加载或选择一张图片。</p>`
          : this.annotations.length
            ? html`<div class="annotation-list">
                ${this.annotations.map((annotation) =>
                  this.renderAnnotationEditor(annotation),
                )}
              </div>`
            : html`
                <div class="panel-empty">
                  当前图片还没有批注。使用“画框”工具在图片上拖拽即可添加。
                </div>
              `}
      </section>
    `;
  }

  private renderAnnotationEditor(annotation: AnnotationRecord) {
    const selected = annotation.id === this.selectedAnnotationId;
    return html`
      <div
        class="annotation-editor ${selected ? 'selected' : ''}"
        data-editor-for=${annotation.id}
        @click=${() => (this.selectedAnnotationId = annotation.id)}
      >
        <div class="annotation-editor-head">
          <span
            class="color-dot"
            style="background:${annotation.color}"
            aria-hidden="true"
          ></span>
          <input
            class="annotation-name-input"
            aria-label="批注名称"
            .value=${annotation.label}
            @input=${(event: Event) =>
              this.updateAnnotationField(
                annotation.id,
                'label',
                (event.target as HTMLInputElement).value,
              )}
          />
          <button
            class="icon-button danger"
            title="删除批注 ${annotation.label}"
            aria-label="删除批注 ${annotation.label}"
            @click=${(event: Event) => {
              event.stopPropagation();
              void this.removeAnnotation(annotation.id);
            }}
          >
            ${this.icon('trash')}
          </button>
        </div>
        <div class="coordinate-grid">
          <label>
            <span>X</span>
            <input
              type="number"
              step="0.1"
              data-field="x"
              aria-label="X 坐标"
              .value=${String(annotation.x)}
              @input=${(event: Event) =>
                this.updateAnnotationField(
                  annotation.id,
                  'x',
                  (event.target as HTMLInputElement).value,
                )}
            />
          </label>
          <label>
            <span>Y</span>
            <input
              type="number"
              step="0.1"
              data-field="y"
              aria-label="Y 坐标"
              .value=${String(annotation.y)}
              @input=${(event: Event) =>
                this.updateAnnotationField(
                  annotation.id,
                  'y',
                  (event.target as HTMLInputElement).value,
                )}
            />
          </label>
          <label>
            <span>宽</span>
            <input
              type="number"
              min="0.1"
              step="0.1"
              data-field="width"
              aria-label="批注宽度"
              .value=${String(annotation.width)}
              @input=${(event: Event) =>
                this.updateAnnotationField(
                  annotation.id,
                  'width',
                  (event.target as HTMLInputElement).value,
                )}
            />
          </label>
          <label>
            <span>高</span>
            <input
              type="number"
              min="0.1"
              step="0.1"
              data-field="height"
              aria-label="批注高度"
              .value=${String(annotation.height)}
              @input=${(event: Event) =>
                this.updateAnnotationField(
                  annotation.id,
                  'height',
                  (event.target as HTMLInputElement).value,
                )}
            />
          </label>
        </div>
        <p class="coordinate-note">原图坐标 · 像素 · 修改后框体即时校正</p>
      </div>
    `;
  }

  private renderCanvas() {
    const image = this.currentImage;
    return html`
      <section class="canvas-panel" aria-label="图像画布">
        <div
          class="canvas-viewport tool-${this.tool}"
          @pointerdown=${this.onPointerDown}
          @pointermove=${this.onPointerMove}
          @pointerup=${this.onPointerUp}
          @pointercancel=${this.onPointerCancel}
          @pointerleave=${() => {
            if (!this.drag) this.cursorPoint = null;
          }}
          @wheel=${this.onWheel}
        >
          ${image
            ? html`
                <div
                  class="image-surface"
                  data-image-id=${image.id}
                  data-image-width=${image.width}
                  data-image-height=${image.height}
                  data-display-width=${this.displayWidth}
                  data-display-height=${this.displayHeight}
                  style="left:${this.panX}px;top:${this.panY}px;width:${this.displayWidth}px;height:${this.displayHeight}px"
                >
                  <img
                    class="canvas-image"
                    src=${this.currentImageUrl}
                    alt=${image.name}
                    draggable="false"
                  />
                  <div class="annotation-layer">
                    ${this.annotations.map((annotation) =>
                      this.renderCanvasAnnotation(annotation),
                    )}
                    ${this.draftRect
                      ? html`
                          <div
                            class="annotation-box draft"
                            style="left:${this.draftRect.x * this.scale}px;top:${this.draftRect.y * this.scale}px;width:${this.draftRect.width * this.scale}px;height:${this.draftRect.height * this.scale}px"
                          ></div>
                        `
                      : nothing}
                  </div>
                </div>
                <div class="viewport-scale-pill">${percentage(this.scale)}</div>
              `
            : this.renderEmptyState()}

          ${this.toast
            ? html`<div class="toast" role="status">${this.toast}</div>`
            : nothing}
          ${image
            ? html`
                <div class="canvas-help">
                  ${this.tool === 'draw'
                    ? '画框模式：在图片上按住左键拖拽绘制批注框（可连续绘制）'
                    : this.tool === 'pan'
                      ? '平移模式：拖动画布或使用滚轮缩放'
                      : '选择模式：拖动批注框调整位置，右侧可精确校正坐标'}
                </div>
              `
            : nothing}
        </div>
      </section>
    `;
  }

  private renderCanvasAnnotation(annotation: AnnotationRecord) {
    const selected = annotation.id === this.selectedAnnotationId;
    const borderWidth = Math.max(1, 2 * this.scale);
    const fontSize = Math.max(4.5, 12 * this.scale);
    const paddingY = Math.max(1.5, 4 * this.scale);
    const paddingX = Math.max(2, 8 * this.scale);
    return html`
      <div
        class="annotation-box ${selected ? 'selected' : ''}"
        data-annotation-id=${annotation.id}
        data-x=${annotation.x}
        data-y=${annotation.y}
        data-width=${annotation.width}
        data-height=${annotation.height}
        style="left:${annotation.x * this.scale}px;top:${annotation.y * this.scale}px;width:${annotation.width * this.scale}px;height:${annotation.height * this.scale}px;border-color:${annotation.color};border-width:${borderWidth}px;background:${annotation.color}24"
        title="${annotation.label} · x ${annotation.x}, y ${annotation.y}, ${annotation.width} × ${annotation.height}"
      >
        <span
          class="annotation-label"
          style="background:${annotation.color};font-size:${fontSize}px;padding:${paddingY}px ${paddingX}px;border-radius:${Math.max(2, 3 * this.scale)}px"
        >
          ${annotation.label || '未命名批注'}
        </span>
      </div>
    `;
  }

  private renderEmptyState() {
    return html`
      <div class="empty-state">
        <div class="empty-mark">${this.icon('image')}</div>
        <h2>把本地图片带到画布上</h2>
        <p>
          图片不会上传。缩放、平移或调整窗口后，批注仍锚定在原始像素坐标。
        </p>
        <div class="empty-actions">
          <button
            class="action-button primary"
            @click=${this.openImagePicker}
          >
            ${this.icon('plus')}<span>选择本地图片</span>
          </button>
          <button class="action-button" @click=${this.seedSample}>载入示例</button>
        </div>
      </div>
    `;
  }

  private renderStatus() {
    const image = this.currentImage;
    const coordinate = this.cursorPoint
      ? `${Math.round(this.cursorPoint.x)}, ${Math.round(this.cursorPoint.y)}`
      : '—, —';
    return html`
      <footer class="status-bar">
        <div class="status-main">
          <span>${image?.name ?? '未选择图片'}</span>
          <span class="status-separator">·</span>
          <span>${image ? `${image.width}×${image.height}` : '—'}</span>
          <span class="status-separator">|</span>
          <span>原图坐标 ${coordinate}</span>
          <span class="status-separator">|</span>
          <span>显示比例 ${percentage(this.scale)}</span>
          <span class="status-separator">|</span>
          <span>批注 ${this.annotations.length}</span>
        </div>
        <div class="status-side">
          <span class="save-indicator ${this.saveState}">
            <span class="save-dot"></span>
            ${this.saveState === 'saving'
              ? '正在保存到本机'
              : '已保存到本机浏览器'}
          </span>
          <span class="shortcut-hint">
            V 选择 · D 画框 · H 平移 · F 适应 · 滚轮缩放 · Delete
            删除
          </span>
        </div>
      </footer>
    `;
  }

  private icon(
    name:
      | 'image'
      | 'plus'
      | 'cursor'
      | 'draw'
      | 'pan'
      | 'trash',
  ) {
    const paths = {
      image:
        '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.6"/><path d="m21 15-4.5-4.5L7 20"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      cursor:
        '<path d="m5 3 14 8-6.2 1.7L9 19z"/><path d="m13 14 4 5"/>',
      draw:
        '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 9h17"/>',
      pan:
        '<path d="M8 11V6a1.5 1.5 0 0 1 3 0v4-6a1.5 1.5 0 0 1 3 0v6-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v7c0 4-2.6 6-6.3 6h-1.4a6 6 0 0 1-4.8-2.4L4.3 14a1.6 1.6 0 0 1 2.4-2.1L8 13"/>',
      trash:
        '<path d="M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14M10 11v6M14 11v6"/>',
    } as const;
    return html`
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        ${unsafeSVG(paths[name])}
      </svg>
    `;
  }
}

customElements.define('image-annotator-app', ImageAnnotatorApp);

declare global {
  interface HTMLElementTagNameMap {
    'image-annotator-app': ImageAnnotatorApp;
  }
}
