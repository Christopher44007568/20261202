// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { App } from "../App.tsx";
import { AppProvider, STORAGE_KEY } from "../../store/AppContext.tsx";

function renderApp() {
  return render(
    <AppProvider>
      <App />
    </AppProvider>,
  );
}

describe("App 集成冒烟", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("渲染两套路线、分类计数与重名步骤且不错配", () => {
    renderApp();
    expect(screen.getByText("生产路线换线步骤差异推演器")).toBeTruthy();
    const legendText = screen.getByText("生产路线换线步骤差异推演器")
      .closest(".topbar")!.textContent!;
    expect(legendText).toContain("可复用 5");
    expect(legendText).toContain("冲突 4");
    expect(legendText).toContain("移除 1");
    expect(legendText).toContain("新增 1");
    // 两个重名“外观检查”都出现，且各自挂在对应设备下。
    const qc01Cards = screen.getAllByText("EQ-QC-01");
    const qc02Cards = screen.getAllByText("EQ-QC-02");
    expect(qc01Cards.length).toBeGreaterThan(0);
    expect(qc02Cards.length).toBeGreaterThan(0);
    // 必须新增的气密性检测与被移除的激光打标同时可见（限定差异卡片，排除关系编辑区）。
    expect(screen.getByText("气密性检测")).toBeTruthy();
    const removedLaser = screen
      .getAllByText("激光打标")
      .map((node) => node.closest(".step-card"))
      .find((card) => card !== null);
    expect(removedLaser).toBeTruthy();
  });

  it("锁定可复用步骤后预览出现锁定标记，撤销后恢复", () => {
    renderApp();
    const lockButtons = screen.getAllByRole("button", { name: "锁定该共用步骤" });
    expect(lockButtons.length).toBe(5);
    act(() => {
      fireEvent.click(lockButtons[0]!);
    });
    expect(screen.getAllByText("已锁定").length).toBeGreaterThan(0);
    const lockPanel = screen.getByText(/锁定的共用步骤（/).closest(".panel")!;
    expect(lockPanel.textContent).toContain("锁定的共用步骤（1）");

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "撤销" }));
    });
    expect(screen.queryAllByText("已锁定")).toHaveLength(0);
  });

  it("修改前置关系后版本号递增，撤销后恢复，且状态写入 localStorage", () => {
    renderApp();
    // 切到 B 线再打开关系编辑区。
    act(() => {
      fireEvent.change(screen.getByDisplayValue("A 线 · 现行路线"), {
        target: { value: "route-B" },
      });
    });
    const editorText = () => screen.getByText(/前置关系编辑/).closest(".panel")!.textContent!;
    expect(editorText()).toContain("数据版本 v1");

    // 移除 b5 的一条已有前置 b4；同名 chip 在每行都存在，必须限定行范围。
    const b5Row = document.querySelector('[data-step-id="b5"]')!;
    const b4Chip = within(b5Row as HTMLElement).getByRole("button", {
      name: "外壳装配",
    }) as HTMLButtonElement;
    expect(b4Chip.className).toContain("on");
    act(() => {
      fireEvent.click(b4Chip);
    });
    expect(editorText()).toContain("数据版本 v2");

    const persisted = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(persisted.state.routes["route-B"].version).toBe(2);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "撤销" }));
    });
    const restored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(restored.state.routes["route-B"].version).toBe(1);
  });

  it("切换换线方向后来源/目标路线互换", () => {
    renderApp();
    const direction = screen.getByDisplayValue("A 线 → B 线");
    act(() => {
      fireEvent.change(direction, { target: { value: "BtoA" } });
    });
    // 反向后 b9 气密性检测变成“换线移除”，a9 激光打标变成“必须新增”。
    const leakCard = screen.getAllByText("气密性检测")[0]!.closest(".step-card")!;
    expect(within(leakCard as HTMLElement).getByText("换线移除")).toBeTruthy();
    const laserCard = screen.getAllByText("激光打标")[0]!.closest(".step-card")!;
    expect(within(laserCard as HTMLElement).getByText("必须新增")).toBeTruthy();
  });
});
