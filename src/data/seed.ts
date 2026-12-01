import type { Avoidance, Material, Reviewer } from '../types'

export const seedReviewers: Reviewer[] = [
  { id: 'r01', name: '王立新', org: '结构设计所', cap: 5, completed: 3 },
  { id: 'r02', name: '李慧敏', org: '岩土工程所', cap: 4, completed: 1 },
  { id: 'r03', name: '张建国', org: '机电设备所', cap: 6, completed: 4 },
  { id: 'r04', name: '陈思远', org: '结构设计所', cap: 4, completed: 0 },
  { id: 'r05', name: '刘雅芳', org: '造价咨询部', cap: 5, completed: 2 },
  { id: 'r06', name: '赵国强', org: '岩土工程所', cap: 3, completed: 1 },
  { id: 'r07', name: '孙晓梅', org: '机电设备所', cap: 4, completed: 2 },
  { id: 'r08', name: '周文斌', org: '总工办公室', cap: 6, completed: 5 },
]

export const seedMaterials: Material[] = [
  { id: 'm01', title: '城东污水处理厂扩建初步设计', category: '市政工程', required: 3 },
  { id: 'm02', title: '滨江大道跨线桥施工图', category: '桥梁工程', required: 2 },
  { id: 'm03', title: '科创园二期深基坑支护方案', category: '岩土工程', required: 2 },
  { id: 'm04', title: '老城区雨污分流改造概算', category: '造价文件', required: 2 },
  { id: 'm05', title: '数据中心暖通系统专项设计', category: '机电工程', required: 3 },
  { id: 'm06', title: '保障房项目装配式结构论证', category: '结构工程', required: 2 },
  { id: 'm07', title: '地铁上盖物业抗浮设计报告', category: '岩土工程', required: 2 },
  { id: 'm08', title: '智慧园区弱电智能化图纸', category: '机电工程', required: 2 },
  { id: 'm09', title: '河堤加固工程安全评估', category: '市政工程', required: 2 },
  { id: 'm10', title: '会展中心大跨度屋盖计算书', category: '结构工程', required: 3 },
]

export const seedAvoidances: Avoidance[] = [
  { materialId: 'm01', reviewerId: 'r01', reason: '参与前期方案编制' },
  { materialId: 'm01', reviewerId: 'r05', reason: '与申报单位存在项目合作' },
  { materialId: 'm03', reviewerId: 'r02', reason: '本单位牵头项目' },
  { materialId: 'm03', reviewerId: 'r06', reason: '本单位牵头项目' },
  { materialId: 'm05', reviewerId: 'r03', reason: '直系亲属任职于申报单位' },
  { materialId: 'm06', reviewerId: 'r04', reason: '担任该项目顾问' },
  { materialId: 'm07', reviewerId: 'r02', reason: '与申报单位存在项目合作' },
  { materialId: 'm08', reviewerId: 'r07', reason: '参与前期方案编制' },
  { materialId: 'm10', reviewerId: 'r01', reason: '本单位牵头项目' },
  { materialId: 'm10', reviewerId: 'r04', reason: '本单位牵头项目' },
]
