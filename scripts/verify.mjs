import assert from 'node:assert/strict';
import { INITIAL_DELEGATIONS, grantKey } from '../src/model.js';
import { analyze } from '../src/engine.js';

const DATE = '2026-12-02';
let result = analyze(INITIAL_DELEGATIONS, DATE);
const statusOf = (id) => result.edgeState[id].status;

// 1. 正常委托有效
assert.equal(statusOf('d1'), 'valid');
assert.equal(statusOf('d3'), 'valid');
assert.equal(statusOf('d10'), 'valid');

// 2. 越权委托：Bob 下放自己不具备的 CRM 管理员
assert.equal(statusOf('d4'), 'overPrivilege');

// 3. 上游断链：Jack 仅收到越权委托 d4，自身无任何有效授权，d6 连带失效
assert.equal(statusOf('d6'), 'upstreamBroken');
assert.ok(!(result.held.jack || []).length, 'Jack 不应持有任何有效权限');
assert.ok(!(result.held.iris || []).length, 'Iris 不应经断链获得权限');

// 4. 循环委托：d8 与 d9 构成 Dave ↔ Henry 环
assert.deepEqual([...result.cycleEdgeIds].sort(), ['d8', 'd9']);

// 5. 过期但仍可见：d2 已过期且未撤销
assert.equal(statusOf('d2'), 'expired');
assert.ok(result.issues.expired.some((edge) => edge.id === 'd2'));

// 6. 同一人员多角色按委托分别展示路径
const frankChains = result.chains.filter((chain) => chain.personId === 'frank');
assert.ok(frankChains.some((chain) => chain.role === 'editor' && chain.scope === 'docs'));

// 7. 撤销中间委托 d3 后，下游 d5、d11 即时失效
const afterRevoke = INITIAL_DELEGATIONS.map((edge) =>
  edge.id === 'd3' ? { ...edge, revoked: true } : edge
);
result = analyze(afterRevoke, DATE);
assert.equal(result.edgeState.d3.status, 'revoked');
assert.ok(
  ['overPrivilege', 'upstreamBroken'].includes(result.edgeState.d5.status),
  'd5 应在 d3 撤销后失效'
);
assert.ok(!result.authorizedIds.has('d5'));
assert.ok(!result.authorizedIds.has('d11'));
assert.ok(
  !(result.held.liam || []).includes(grantKey('viewer', 'crm_customer')),
  'Liam 经委托链获得的权限应随撤销消失'
);
assert.ok(!(result.held.karen || []).length, 'Karen 的委托权限应即时消失');

// 8. 日期推进到全部委托结束后，d1 转为过期，授权不再经委托传播
result = analyze(INITIAL_DELEGATIONS, '2027-01-02');
assert.equal(result.edgeState.d1.status, 'expired');
assert.ok(!result.authorizedIds.has('d1'));
assert.ok(result.chains.every((chain) => !chain.edgeIds.includes('d1')));

console.log('全部 8 项引擎断言通过 ✔');
