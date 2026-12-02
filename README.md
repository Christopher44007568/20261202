# 20261202

Repository initialized for 20261202.

## 档案目录层级重排器

Web Components + TypeScript 实现的档案目录（卷宗/案卷/文件）层级重排工具，数据全部来自本地样例 `src/data.ts`。

### 运行

```sh
npm run build      # 编译 TypeScript 到 dist/
npm run serve      # 启动静态服务器后访问 http://localhost:8080
npm test           # 编译并运行 store 核心逻辑测试
```

### 功能

- 鼠标拖放（放入/前置/后置三区域）与全键盘重排（M 拾起、Enter 放下、Esc 取消）
- 实时检测重复编号、失效链接（编号路径引用）与空分支
- 整批移动预览对话框，确认后原子提交，任一失败整批回滚
- 阻止把祖先移动到其后代之下
- 撤销（Ctrl+Z）恢复层级、展开状态与引用清单
- 窄屏（≤720px）下布局折叠为单列，仍可只用键盘完成重排
