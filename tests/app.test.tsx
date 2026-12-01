// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { App } from "../src/ui/App";
import { Workspace } from "../src/core/workspace";

declare global {
  // eslint-disable-next-line no-var
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

let container: HTMLDivElement;
let root: Root;

function setInput(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function click(el: Element) {
  el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
}

function findButton(text: string): HTMLButtonElement {
  const btn = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes(text));
  if (!btn) throw new Error(`button not found: ${text}`);
  return btn;
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  window.localStorage.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
  act(() => {
    root = createRoot(container);
    root.render(<App />);
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("App (jsdom, offline)", () => {
  it("saves a point through the UI into the durable local queue", () => {
    act(() => click(findButton("新建观察点")));
    const [nameInput] = [...container.querySelectorAll(".editor input")] as HTMLInputElement[];
    const textarea = container.querySelector(".editor textarea") as HTMLTextAreaElement;
    act(() => {
      setInput(nameInput, "冰斗 C1");
      setInput(textarea, "冰斗底部见冰川擦痕。");
    });
    act(() => click(findButton("保存")));

    const log = JSON.parse(window.localStorage.getItem("gsw.oplog.v1")!);
    expect(log).toHaveLength(1);
    expect(log[0].payload.kind).toBe("upsertPoint");
    expect(log[0].payload.point.name).toBe("冰斗 C1");
    expect(container.textContent).toContain("冰斗 C1");
  });

  it("restores records and drafts after a simulated reload", () => {
    act(() => click(findButton("新建观察点")));
    const [nameInput] = [...container.querySelectorAll(".editor input")] as HTMLInputElement[];
    act(() => setInput(nameInput, "风蚀柱 F3"));
    // Do NOT save: simulate a forced refresh with only a draft on disk.
    act(() => root.unmount());

    const revived = new Workspace(window.localStorage);
    const drafts = revived.getDrafts();
    expect(Object.values(drafts).some((d) => d.name === "风蚀柱 F3")).toBe(true);

    // Remount the app: the draft must reappear in the editor.
    act(() => {
      root = createRoot(container);
      root.render(<App />);
    });
    act(() => click(findButton("新建观察点")));
    const [restored] = [...container.querySelectorAll(".editor input")] as HTMLInputElement[];
    expect(restored.value).toBe("风蚀柱 F3");
  });
});
