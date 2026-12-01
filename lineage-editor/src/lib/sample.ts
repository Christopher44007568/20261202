import { fieldPortId, transformInPortId, transformOutPortId } from './geometry'
import type { GraphState } from './types'

export function createSampleGraph(): GraphState {
  const ordersIn = fieldPortId('ds_orders', 'f_order_amt')
  const ordersCurrency = fieldPortId('ds_orders', 'f_currency')
  const ordersId = fieldPortId('ds_orders', 'f_order_id')
  const usersCity = fieldPortId('ds_users', 'f_city')
  const usersLevel = fieldPortId('ds_users', 'f_level')

  const tFxOut = transformOutPortId('t_fx', 'm_fx')
  const tCityOut = transformOutPortId('t_city', 'm_city')
  const tIdOut = transformOutPortId('t_id', 'm_id')
  const tJoinIn = transformInPortId('t_join', 'm_join')

  return {
    version: 1,
    fixes: [],
    nodes: [
      {
        id: 'ds_orders',
        kind: 'dataset',
        title: '订单数据集',
        x: 40,
        y: 80,
        mappings: [],
        fields: [
          { id: 'f_order_amt', name: 'order_amount', type: 'decimal' },
          { id: 'f_currency', name: 'currency', type: 'string' },
          { id: 'f_order_id', name: 'order_id', type: 'string' },
          { id: 'f_channel', name: 'channel', type: 'string' }
        ]
      },
      {
        id: 'ds_users',
        kind: 'dataset',
        title: '用户数据集',
        x: 40,
        y: 300,
        mappings: [],
        fields: [
          { id: 'f_city', name: 'city', type: 'string' },
          { id: 'f_level', name: 'user_level', type: 'string' }
        ]
      },
      {
        id: 't_fx',
        kind: 'transform',
        title: '汇率换算',
        x: 340,
        y: 80,
        fields: [],
        mappings: [
          {
            id: 'm_fx',
            name: 'CNY 金额',
            type: 'lookup + multiply',
            inputFieldIds: [ordersIn, ordersCurrency],
            outputFieldIds: [tJoinIn]
          }
        ]
      },
      {
        id: 't_city',
        kind: 'transform',
        title: '城市归一化',
        x: 340,
        y: 320,
        fields: [],
        mappings: [
          {
            id: 'm_city',
            name: '标准城市',
            type: 'mapping',
            inputFieldIds: [usersCity, usersLevel],
            outputFieldIds: [tJoinIn]
          }
        ]
      },
      {
        id: 't_id',
        kind: 'transform',
        title: '订单号清洗',
        x: 340,
        y: 470,
        fields: [],
        mappings: [
          {
            id: 'm_id',
            name: '清洗后订单号',
            type: 'trim + upper',
            inputFieldIds: [ordersId],
            outputFieldIds: [tJoinIn]
          }
        ]
      },
      {
        id: 't_join',
        kind: 'transform',
        title: '宽表汇聚',
        x: 640,
        y: 180,
        fields: [],
        mappings: [
          {
            id: 'm_join',
            name: '汇聚字段',
            type: 'join',
            inputFieldIds: [tFxOut, tCityOut, tIdOut],
            outputFieldIds: [fieldPortId('out_dw', 'f_gmv'), fieldPortId('out_dw', 'f_region')]
          }
        ]
      },
      {
        id: 'out_dw',
        kind: 'output',
        title: '数仓输出表',
        x: 940,
        y: 160,
        mappings: [],
        fields: [
          { id: 'f_gmv', name: 'gmv_cny', type: 'decimal', sources: [] },
          { id: 'f_region', name: 'region', type: 'string', sources: [] }
        ]
      }
    ]
  }
}
