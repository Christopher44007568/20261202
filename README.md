# 法律证据现场复核台

浏览器端本地应用（Svelte + TypeScript），用于现场记录证据编号、观察结论与核对项。
全部处理与持久化均在本地完成（`localStorage`），不经过任何网络请求。

## 功能

- 按证据编号新建复核记录，填写观察结论与核对项（勾选 + 备注）
- 确认后记录在本地锁定，锁定版本不可编辑
- 任何撤销（重开）必须选择新的版本号，并自动写入可查看的操作记录
- 旧版本、确认状态与本地操作时间全部保留，历史版本只读可查
- 删除记录同样留痕，操作日志在记录删除后仍保留

## 运行

```bash
npm install
npm run dev      # 开发模式
npm run build    # 生产构建（输出 dist/）
npm run check    # svelte-check 类型检查
```

## 逻辑冒烟测试

```bash
./node_modules/.bin/esbuild test/store.smoke.ts --bundle --platform=node \
  --format=esm --outfile=/tmp/store.smoke.mjs --log-level=error
node /tmp/store.smoke.mjs
```
