import { resetIdCounter } from './ids.js';

export function buildSampleModel() {
  resetIdCounter(100);

  const fields = [
    { id: 'f1', name: '会员等级', values: ['普通', '银卡', '金卡', '黑钻'] },
    { id: 'f2', name: '所在地区', values: ['华东', '华南', '华北', '海外'] },
    { id: 'f3', name: '下单渠道', values: ['App', '小程序', '线下'] },
    { id: 'f4', name: '设备系统', values: ['iOS', 'Android'] }
  ];

  const nodes = {
    c1: {
      id: 'c1',
      type: 'condition',
      name: '会员等级分流',
      fieldId: 'f1',
      branches: [
        { id: 'b11', label: '高价值会员', values: ['金卡', '黑钻'], childId: 'c2' },
        { id: 'b12', label: '银卡会员', values: ['银卡'], childId: 'r1' }
      ],
      defaultChildId: 'r2'
    },
    c2: {
      id: 'c2',
      type: 'condition',
      name: '渠道偏好判断',
      fieldId: 'f3',
      branches: [
        { id: 'b21', label: '数字自助', values: ['App', '小程序'], childId: 'r3' },
        { id: 'b22', label: '到店服务', values: ['线下'], childId: 'r4' }
      ],
      defaultChildId: 'c3'
    },
    c3: {
      id: 'c3',
      type: 'condition',
      name: '地区活动匹配',
      fieldId: 'f2',
      branches: [
        { id: 'b31', label: '华东活动', values: ['华东'], childId: 'r5' },
        { id: 'b32', label: '华南活动', values: ['华南'], childId: 'r6' },
        { id: 'b33', label: '华北活动', values: ['华北'], childId: 'r7' }
      ],
      defaultChildId: 'r2'
    },
    r1: {
      id: 'r1',
      type: 'leaf',
      name: '银卡成长礼',
      description: '双倍积分权益，有效期 30 天。',
      tags: ['成长会员']
    },
    r2: {
      id: 'r2',
      type: 'leaf',
      name: '会员通用礼',
      description: '发放基础积分礼包并进入成长计划。',
      tags: ['默认结果']
    },
    r3: {
      id: 'r3',
      type: 'leaf',
      name: '数字专享礼包',
      description: '发放 9 折券与 200 积分，7 日内有效。',
      tags: ['高价值', '数字']
    },
    r4: {
      id: 'r4',
      type: 'leaf',
      name: '门店礼遇',
      description: '赠送咖啡券与专属导购服务。',
      tags: ['高价值', '线下']
    },
    r5: {
      id: 'r5',
      type: 'leaf',
      name: '华东会员日',
      description: '周五会员日加赠 50 元品类券。',
      tags: ['区域权益']
    },
    r6: {
      id: 'r6',
      type: 'leaf',
      name: '华南清凉季',
      description: '赠送夏日限定饮品兑换券。',
      tags: ['区域权益']
    },
    r7: {
      id: 'r7',
      type: 'leaf',
      name: '华北焕新礼',
      description: '家电品类满 599 元减 60 元。',
      tags: ['区域权益']
    }
  };

  return { fields, nodes, rootId: 'c1' };
}

export const sampleInput = {
  f1: '金卡',
  f2: '华北',
  f3: 'App',
  f4: 'iOS'
};
