import type { Graph } from './types';

/**
 * 内置示例规则：
 * 金额 >= 20000       → 财务总监审批 → 通过
 * 3000 <= 金额 < 20000 → 部门经理审批 → 条件(是否涉外)
 * 其余          → 主管审批 → 通过
 * 涉外 → 法务会签 → 升级；非涉外 → 通过
 */
export function createDefaultGraph(): Graph {
  const condAmount = 'cond_amount';
  const condForeign = 'cond_foreign';
  const roleDirector = 'role_director';
  const roleManager = 'role_manager';
  const roleLead = 'role_lead';
  const roleLegal = 'role_legal';
  const outApproved = 'out_approved';
  const outEscalated = 'out_escalated';

  return {
    rootId: condAmount,
    nodes: [
      {
        id: condAmount,
        type: 'condition',
        title: '金额判断',
        x: 60,
        y: 200,
        fallback: roleLead,
        branches: [
          {
            id: 'br_high',
            label: '大额（≥20000）',
            conditions: [{ id: 'c_high', field: 'amount', operator: 'gte', value: 20000 }],
            target: roleDirector
          },
          {
            id: 'br_mid',
            label: '中额（3000–20000）',
            conditions: [
              { id: 'c_mid_1', field: 'amount', operator: 'gte', value: 3000 },
              { id: 'c_mid_2', field: 'amount', operator: 'lt', value: 20000 }
            ],
            target: roleManager
          }
        ]
      },
      {
        id: condForeign,
        type: 'condition',
        title: '是否涉外',
        x: 660,
        y: 300,
        fallback: outApproved,
        branches: [
          {
            id: 'br_foreign',
            label: '涉外',
            conditions: [{ id: 'c_foreign', field: 'isForeign', operator: 'eq', value: 'true' }],
            target: roleLegal
          }
        ]
      },
      {
        id: roleDirector,
        type: 'role',
        title: '财务总监',
        x: 380,
        y: 60,
        approver: '财务总监',
        next: outApproved
      },
      {
        id: roleManager,
        type: 'role',
        title: '部门经理',
        x: 380,
        y: 300,
        approver: '部门经理',
        next: condForeign
      },
      {
        id: roleLead,
        type: 'role',
        title: '直属主管',
        x: 380,
        y: 540,
        approver: '直属主管',
        next: outApproved
      },
      {
        id: roleLegal,
        type: 'role',
        title: '法务会签',
        x: 920,
        y: 200,
        approver: '法务专员',
        next: outEscalated
      },
      {
        id: outApproved,
        type: 'outcome',
        title: '审批通过',
        x: 1180,
        y: 360,
        kind: 'approved',
        note: '流程正常结束并通过'
      },
      {
        id: outEscalated,
        type: 'outcome',
        title: '升级处理',
        x: 1180,
        y: 120,
        kind: 'escalated',
        note: '涉外事项升级评审'
      }
    ]
  };
}
