import { writeFileSync } from 'node:fs';

const base = 'http://127.0.0.1:9222';
const target = await (await fetch(`${base}/json/new?http://localhost:4399/`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const messageId = ++id;
    pending.set(messageId, resolve);
    ws.send(JSON.stringify({ id: messageId, method, params }));
  });

const logs = [];
ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message.result);
    pending.delete(message.id);
  }
  if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
    logs.push(message.params.args.map((arg) => arg.value ?? arg.description).join(' '));
  }
  if (message.method === 'Runtime.exceptionThrown') {
    logs.push('EXCEPTION: ' + message.params.exceptionDetails.exception?.description);
  }
});

await new Promise((resolve) => ws.addEventListener('open', resolve));
await send('Runtime.enable');
await send('Page.enable');
await send('Storage.clearDataForOrigin', { origin: 'http://localhost:4399', storageTypes: 'local_storage' });
await send('Page.reload', { ignoreCache: true });
await new Promise((resolve) => setTimeout(resolve, 1500));
await new Promise((resolve) => setTimeout(resolve, 1500));

const evalJs = async (expression) => {
  const result = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true
  });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
};

const failures = [];
const check = (cond, label) => {
  if (cond) console.log('ok  :', label);
  else {
    failures.push(label);
    console.error('FAIL:', label);
  }
};

check((await evalJs(`document.querySelectorAll('svg g.node').length`)) === 8, '画布渲染 8 个节点');
const edgeCount = await evalJs(`document.querySelectorAll('svg path.edge').length`);
check(edgeCount >= 7, `渲染连线（实际 ${edgeCount} 条）`);
check(
  (await evalJs(`[...document.querySelectorAll('.tabs button')].map(b=>b.textContent.trim()).join('|')`)) ===
    '节点配置|路径追踪|重叠检查',
  '三个侧边栏标签存在'
);

await evalJs(`[...document.querySelectorAll('.tabs button')].find(b=>b.textContent.includes('路径追踪')).click()`);
await new Promise((resolve) => setTimeout(resolve, 200));
check((await evalJs(`document.querySelectorAll('.sample-chip').length`)) === 8, '列出 8 条本地样例');

await evalJs(`document.querySelectorAll('.sample-chip')[3].click()`);
await new Promise((resolve) => setTimeout(resolve, 200));
check(
  (await evalJs(`document.querySelectorAll('svg path.edge.active').length`)) === 2,
  '选中 #4 后高亮 2 条命中边'
);
check(
  (await evalJs(`document.querySelectorAll('svg g.node.on-path').length`)) === 3,
  '选中 #4 后高亮 3 个命中节点'
);
check((await evalJs(`document.querySelector('.path-line')?.textContent`)).includes('金额判断 → 财务总监 → 审批通过'), '#4 命中路径文本正确');

await evalJs(`[...document.querySelectorAll('.tabs button')].find(b=>b.textContent.includes('重叠检查')).click()`);
await new Promise((resolve) => setTimeout(resolve, 200));
check((await evalJs(`document.querySelector('.overlap-panel .ok')?.textContent`)).includes('未出现重叠'), '默认规则重叠检查通过');

// 制造重叠：把金额判断的中额分支改成只要求 amount>=3000，与大额分支重叠
await evalJs(`[...document.querySelectorAll('.tabs button')].find(b=>b.textContent.includes('节点配置')).click()`);
await evalJs(`document.querySelectorAll('svg g.node')[0].dispatchEvent(new MouseEvent('click',{bubbles:true}))`);
await new Promise((resolve) => setTimeout(resolve, 150));
check(
  (await evalJs(`document.querySelector('.inspector h3')?.textContent`)) === '节点配置',
  '单击节点后打开节点配置'
);
// 中额分支的第二个条件是「金额 小于 20000」，把它的值改成极大数，使中额退化为 amount>=3000，与大额 >=20000 重叠
await evalJs(`(() => {
  const rows = [...document.querySelectorAll('.branch .condition')];
  const targetRow = rows.find(row => {
    const operator = row.querySelectorAll('select')[1].value;
    return operator === 'lt';
  });
  const input = targetRow.querySelector('input');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, '99999999');
  input.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
await evalJs(`[...document.querySelectorAll('.tabs button')].find(b=>b.textContent.includes('重叠检查')).click()`);
await new Promise((resolve) => setTimeout(resolve, 200));
const overlapCount = await evalJs(`document.querySelectorAll('.overlap-panel .warning').length`);
check(overlapCount >= 1, '制造重叠后出现告警卡片');
const sampleTags = await evalJs(`[...document.querySelectorAll('.overlap-panel .warning .sample-tag')].map(e=>e.textContent).join(',')`);
check(sampleTags.includes('#4'), `重叠卡片显示具体样例序号（${sampleTags}）`);

// 角色删除保护：选中部门经理角色并删除，应弹出重新分配模态框
await evalJs(`[...document.querySelectorAll('.tabs button')].find(b=>b.textContent.includes('节点配置')).click()`);
await evalJs(`[...document.querySelectorAll('svg g.node')].find(el => el.textContent.includes('部门经理')).dispatchEvent(new MouseEvent('click',{bubbles:true}))`);
await new Promise((resolve) => setTimeout(resolve, 150));
await evalJs(`document.querySelector('.inspector .danger').click()`);
await new Promise((resolve) => setTimeout(resolve, 150));
check(
  (await evalJs(`document.querySelector('.modal h3')?.textContent`)) === '无法直接删除角色节点',
  '删除被引用角色时弹出阻止/重新分配模态框'
);
check(
  (await evalJs(`document.querySelectorAll('.modal .refs li').length`)) >= 1,
  '模态框列出全部引用来源'
);
await evalJs(`(() => {
  const sel = document.querySelector('.modal select');
  const option = [...sel.options].find((o) => o.textContent.includes('直属主管'));
  if (!option) throw new Error('no target option');
  sel.value = option.value;
  sel.dispatchEvent(new Event('change', { bubbles: true }));
})()`);
await new Promise((resolve) => setTimeout(resolve, 100));
check(
  (await evalJs(`document.querySelector('.modal .primary').disabled`)) === false,
  '选择目标后确认按钮可用'
);
await evalJs(`document.querySelector('.modal .primary').click()`);
await new Promise((resolve) => setTimeout(resolve, 200));
check(
  (await evalJs(`document.querySelector('.modal')`)) === null,
  '重新分配后模态框关闭并完成删除'
);
check(
  (await evalJs(`[...document.querySelectorAll('svg g.node')].some(el => el.textContent.includes('部门经理'))`)) === false,
  '部门经理角色节点已被删除'
);

await evalJs(`localStorage.clear()`);

writeFileSync('/tmp/browser-console.log', logs.join('\n'));
check(logs.length === 0, `浏览器控制台无错误 (${logs.length})`);

ws.close();
console.log(failures.length === 0 ? '\n浏览器冒烟测试全部通过' : `\n${failures.length} 项失败`);
process.exit(failures.length === 0 ? 0 : 1);
