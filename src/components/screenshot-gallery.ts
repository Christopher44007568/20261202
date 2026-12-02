import type { ScreenshotRef } from "../models";
import { escapeHtml } from "../utils";

export class ScreenshotGallery extends HTMLElement {
  private screenshots: ScreenshotRef[] = [];

  connectedCallback(): void {
    this.addEventListener("click", this.handleClick);
  }

  disconnectedCallback(): void {
    this.removeEventListener("click", this.handleClick);
  }

  set screenshotsData(value: ScreenshotRef[]) {
    this.screenshots = value;
    this.render();
  }

  get screenshotsData(): ScreenshotRef[] {
    return this.screenshots;
  }

  private handleClick = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const removeButton = target.closest<HTMLButtonElement>("[data-remove-screenshot]");
    if (removeButton) {
      const screenshotId = removeButton.dataset.removeScreenshot;
      if (screenshotId) {
        this.dispatchEvent(
          new CustomEvent("screenshot-remove", {
            bubbles: true,
            detail: { screenshotId },
          }),
        );
      }
    }
  };

  private render(): void {
    if (!this.screenshots.length) {
      this.innerHTML = "";
      this.hidden = true;
      return;
    }
    this.hidden = false;
    this.innerHTML = `
      <div class="screenshot-grid">
        ${this.screenshots.map((shot) => this.renderShot(shot)).join("")}
      </div>
    `;
  }

  private renderShot(shot: ScreenshotRef): string {
    const name = escapeHtml(shot.name);
    const isImage = shot.kind === "upload" && shot.url.startsWith("data:image/");
    const preview = isImage
      ? `<img src="${escapeHtml(shot.url)}" alt="${name}" loading="lazy">`
      : `<div class="shot-placeholder" aria-hidden="true"><span class="shot-glyph"></span></div>`;
    const body =
      shot.url && !isImage
        ? `<a href="${escapeHtml(shot.url)}" target="_blank" rel="noreferrer noopener" class="shot-preview">${preview}</a>`
        : `<div class="shot-preview">${preview}</div>`;

    return `
      <figure class="shot-card" data-screenshot-id="${escapeHtml(shot.id)}">
        ${body}
        <figcaption>
          <span class="shot-name" title="${name}">${name}</span>
          <span class="shot-kind">${shot.kind === "upload" ? "本地截图" : "引用"}</span>
        </figcaption>
        <button
          type="button"
          class="shot-remove"
          data-remove-screenshot="${escapeHtml(shot.id)}"
          aria-label="删除截图引用：${name}"
          title="仅删除此截图引用"
        >×</button>
      </figure>
    `;
  }
}

customElements.define("screenshot-gallery", ScreenshotGallery);
