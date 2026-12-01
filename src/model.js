// 角色等级：数值越大权限越高
export const ROLES = {
  viewer: { id: 'viewer', name: '查看者', level: 1, color: '#64748b' },
  editor: { id: 'editor', name: '编辑者', level: 2, color: '#0284c7' },
  admin: { id: 'admin', name: '管理员', level: 3, color: '#7c3aed' }
};

// 资源范围：children 表达包含关系，scopeContains 判定“委托范围是否超出持有范围”
export const SCOPES = {
  tenant: { id: 'tenant', name: '整个租户', parent: null, color: '#0f766e' },
  crm: { id: 'crm', name: 'CRM 空间', parent: 'tenant', color: '#b45309' },
  crm_customer: { id: 'crm_customer', name: 'CRM/客户数据', parent: 'crm', color: '#be123c' },
  docs: { id: 'docs', name: '文档库', parent: 'tenant', color: '#1d4ed8' }
};

export function scopeContains(holderScope, requestedScope) {
  let current = requestedScope;
  while (current) {
    if (current === holderScope) return true;
    current = SCOPES[current].parent;
  }
  return false;
}

// 人员基础授权（角色 × 资源范围），同一人员可拥有多条
export const BASE_ASSIGNMENTS = [
  { personId: 'alice', role: 'admin', scope: 'crm' },
  { personId: 'bob', role: 'editor', scope: 'crm_customer' },
  { personId: 'carol', role: 'viewer', scope: 'docs' },
  { personId: 'dave', role: 'editor', scope: 'docs' },
  { personId: 'erin', role: 'admin', scope: 'tenant' },
  { personId: 'frank', role: 'viewer', scope: 'crm_customer' },
  { personId: 'henry', role: 'viewer', scope: 'crm_customer' }
];

export const PEOPLE = {
  alice: { id: 'alice', name: 'Alice · 林岚', x: 110, y: 80 },
  bob: { id: 'bob', name: 'Bob · 周博', x: 380, y: 80 },
  carol: { id: 'carol', name: 'Carol · 卡罗', x: 650, y: 80 },
  karen: { id: 'karen', name: 'Karen · 凯岚', x: 920, y: 80 },
  liam: { id: 'liam', name: 'Liam · 励安', x: 1120, y: 80 },
  jack: { id: 'jack', name: 'Jack · 钟捷', x: 380, y: 280 },
  iris: { id: 'iris', name: 'Iris · 艾睿', x: 650, y: 280 },
  dave: { id: 'dave', name: 'Dave · 戴卫', x: 920, y: 280 },
  henry: { id: 'henry', name: 'Henry · 何磊', x: 1120, y: 280 },
  erin: { id: 'erin', name: 'Erin · 艾宁', x: 110, y: 480 },
  frank: { id: 'frank', name: 'Frank · 冯恺', x: 380, y: 480 },
  gina: { id: 'gina', name: 'Gina · 吉娜', x: 650, y: 480 }
};

// 委托：from -> to，携带角色、资源范围、有效期、是否已撤销
// 演示日期基准 2026-12-02
export const INITIAL_DELEGATIONS = [
  {
    id: 'd1', from: 'alice', to: 'bob', role: 'editor', scope: 'crm_customer',
    startDate: '2026-11-01', endDate: '2026-12-31', revoked: false,
    note: '正常委托：Alice 在 CRM 内下放客户数据编辑权'
  },
  {
    id: 'd2', from: 'alice', to: 'erin', role: 'admin', scope: 'crm',
    startDate: '2026-10-01', endDate: '2026-11-15', revoked: false,
    note: '已过期但仍可见：过期路径需要被检测出来'
  },
  {
    id: 'd3', from: 'bob', to: 'carol', role: 'viewer', scope: 'crm_customer',
    startDate: '2026-11-10', endDate: '2026-12-20', revoked: false,
    note: '正常转委托：查看者角色 + 同级范围'
  },
  {
    id: 'd4', from: 'bob', to: 'jack', role: 'admin', scope: 'crm',
    startDate: '2026-11-12', endDate: '2026-12-25', revoked: false,
    note: '越权委托：Bob 仅持有客户数据编辑权，却下放 CRM 管理员'
  },
  {
    id: 'd5', from: 'carol', to: 'karen', role: 'viewer', scope: 'crm_customer',
    startDate: '2026-11-15', endDate: '2026-12-18', revoked: false,
    note: '链条委托：撤销上游后下游应即时失效'
  },
  {
    id: 'd11', from: 'karen', to: 'liam', role: 'viewer', scope: 'crm_customer',
    startDate: '2026-11-17', endDate: '2026-12-19', revoked: false,
    note: '链条末端：撤销 d3 后，d5 与 d11 应同时失效'
  },
  {
    id: 'd6', from: 'jack', to: 'iris', role: 'viewer', scope: 'crm_customer',
    startDate: '2026-11-16', endDate: '2026-12-22', revoked: false,
    note: '上游断链：Jack 未真正获得权限，本委托连带失效'
  },
  {
    id: 'd7', from: 'dave', to: 'gina', role: 'viewer', scope: 'crm_customer',
    startDate: '2026-11-18', endDate: '2027-01-15', revoked: false,
    note: '链条末端：Dave 将查看权转授 Gina'
  },
  {
    id: 'd8', from: 'dave', to: 'henry', role: 'viewer', scope: 'crm_customer',
    startDate: '2026-11-19', endDate: '2027-01-12', revoked: false,
    note: '循环委托：Dave → Henry，与 d9 构成 Dave ↔ Henry 环'
  },
  {
    id: 'd9', from: 'henry', to: 'dave', role: 'viewer', scope: 'crm_customer',
    startDate: '2026-11-20', endDate: '2027-01-10', revoked: false,
    note: '循环委托：Henry → Dave，闭合委托环'
  },
  {
    id: 'd10', from: 'erin', to: 'frank', role: 'editor', scope: 'docs',
    startDate: '2026-11-05', endDate: '2026-12-30', revoked: false,
    note: '正常委托：租户管理员下放文档库编辑权'
  }
];

export function isDateInRange(dateStr, startDate, endDate) {
  const day = new Date(dateStr + 'T00:00:00Z').getTime();
  const start = new Date(startDate + 'T00:00:00Z').getTime();
  const end = new Date(endDate + 'T00:00:00Z').getTime();
  return day >= start && day <= end;
}

export function grantKey(role, scope) {
  return `${role}@${scope}`;
}
