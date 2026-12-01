# 地脉 · 灾害演练观察台

面向灾害演练现场的观察记录工具。使用 Web Components 与 TypeScript 构建，不依赖后端；观察数据保存在浏览器 `localStorage` 中，可离线新增、编辑、删除和回放。

## 启动

```bash
npm install
npm run dev
```

默认地址：`http://localhost:4173`

生产构建与预览：

```bash
npm run build
npm run preview
```

运行计算逻辑测试：

```bash
npm test
```

## 功能

- 带秒级时间标记的观察事件，包含角色、事件类型、现场描述、后续结论与结论状态。
- 按观察日记录，支持前一天、后一天、日期选择和回到今日。
- 按角色筛选当日事件；指标、闭环率、角色分布随记录实时更新。
- 新增、编辑和删除均直接写入本机存储，离线状态下保持可用。
- “重放今日”按时间顺序播放一天的事件，支持拖动进度、上一事件、下一事件、暂停和 1×/2×/4× 速度。
- 删除事件后，事件编号和回放总时长均由当前事件集重新派生，不保留旧序号或旧总时长。
- 系统时间回拨时，时钟以已见过的最大时间作为下限；时长统一使用非负差值，回放进度限制在 0—100%。

## 离线与数据

- 生产构建注册 Service Worker，首次在线加载后预缓存 HTML、CSS、JS、图标和清单。
- 观察数据不离开本机，存储键为 `dimai-observation-day-v1`。
- 首次启动会按当前日期生成一组示例记录；页面左下角可恢复示例数据。
- 服务时间为浏览器本地时区。

## 代码结构

```text
src/
  components/             Web Components
    observation-app.ts    主观察台、筛选与删除/编辑编排
    event-editor.ts       新增/编辑事件对话框
    replay-player.ts      当日回放播放器
    confirm-dialog.ts     删除确认
  data/seed.ts            相对当前时间的示例数据
  lib/
    events.ts             排序、编号、统计、回放进度
    store.ts              本地持久化与单调时钟保护
    time.ts               时间格式化与非负时长
  types.ts                事件与派生数据类型
public/
  sw.js                   离线缓存
  manifest.webmanifest    PWA 清单
tests/                    时间、编号、删除重算与时钟回拨测试
```

## 时间计算约定

- 事件编号：按 `occurredAt` 升序后从 `01` 开始生成。
- 回放总时长：当日最早事件到最晚事件的时间跨度；不足两条记录时为 `00:00:00`。
- 单条事件偏移：相对当日最早事件的时间差。
- 所有时间差经过 `Math.max(0, later - earlier)` 处理，即使系统时间或导入数据发生倒序也不会出现负时长。
