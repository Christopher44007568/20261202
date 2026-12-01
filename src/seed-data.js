/**
 * 内置示例运输网络：6 个场站、5 类限制条件、11 条有向边。
 * 网络中包含环（B-C-D-B、C-D-E-C），用于验证容量合计不会
 * 因环路而重复计算同一条边。
 */

/** @returns {{ stations: Array, constraints: Array, edges: Array }} */
export function createSeedData() {
  const stations = [
    { id: 's', name: '起始场站 S', pos: { x: 90, y: 300 } },
    { id: 'a', name: '场站 A', pos: { x: 270, y: 120 } },
    { id: 'b', name: '场站 B', pos: { x: 270, y: 480 } },
    { id: 'c', name: '场站 C', pos: { x: 470, y: 300 } },
    { id: 'd', name: '场站 D', pos: { x: 650, y: 480 } },
    { id: 'e', name: '场站 E', pos: { x: 800, y: 120 } },
    { id: 't', name: '目的场站 T', pos: { x: 940, y: 300 } },
  ];

  const constraints = [
    { id: 'c-height', name: '限高 3.8m', desc: '途经隧道，车辆总高度不得超过 3.8 米' },
    { id: 'c-weight', name: '限重 30t', desc: '桥梁承载能力限制，单车载重不超过 30 吨' },
    { id: 'c-hazmat', name: '禁运危化品', desc: '沿线为水源保护区，禁止危险化学品运输' },
    { id: 'c-time', name: '夜间限行', desc: '22:00-06:00 禁止大型车辆通行' },
    { id: 'c-width', name: '限宽 2.5m', desc: '乡道窄路，车身宽度不得超过 2.5 米' },
  ];

  const edges = [
    { id: 'e-sa', from: 's', to: 'a', capacity: 15, distance: 42, constraintId: 'c-height', closed: false },
    { id: 'e-sb', from: 's', to: 'b', capacity: 11, distance: 55, constraintId: 'c-weight', closed: false },
    { id: 'e-ac', from: 'a', to: 'c', capacity: 12, distance: 38, constraintId: null, closed: false },
    { id: 'e-ae', from: 'a', to: 'e', capacity: 6, distance: 70, constraintId: 'c-hazmat', closed: false },
    { id: 'e-bc', from: 'b', to: 'c', capacity: 9, distance: 30, constraintId: null, closed: false },
    { id: 'e-bd', from: 'b', to: 'd', capacity: 8, distance: 46, constraintId: 'c-time', closed: false },
    { id: 'e-cd', from: 'c', to: 'd', capacity: 7, distance: 34, constraintId: 'c-width', closed: false },
    { id: 'e-dc', from: 'd', to: 'c', capacity: 5, distance: 34, constraintId: null, closed: false },
    { id: 'e-de', from: 'd', to: 'e', capacity: 10, distance: 52, constraintId: null, closed: false },
    { id: 'e-ce', from: 'c', to: 'e', capacity: 13, distance: 44, constraintId: null, closed: false },
    { id: 'e-et', from: 'e', to: 't', capacity: 30, distance: 36, constraintId: null, closed: false },
  ];

  return { stations, constraints, edges };
}
