import { createGraph, createNode, createEdge } from './model.js'

function node(id, label, type, x, y, extra = {}) {
  return createNode({ id, label, type, x, y, group: extra.group || null, w: extra.w, h: extra.h })
}
function edge(id, source, target, type) {
  return createEdge({ id, source, target, type })
}

export function buildNormalPageGraph() {
  const nodes = [
    node('n_nav', '顶部导航栏', 'region', 60, 40, { w: 720, h: 70 }),
    node('n_logo', 'Logo', 'control', 90, 58),
    node('n_search', '搜索框', 'control', 260, 58),
    node('n_help', '帮助按钮', 'control', 620, 58),
    node('n_main', '主内容区', 'region', 60, 150, { w: 720, h: 220 }),
    node('n_article', '正文链接', 'control', 90, 180),
    node('n_form', '表单区域', 'region', 280, 150, { w: 260, h: 120 }),
    node('n_input', '输入框', 'control', 300, 180),
    node('n_checkbox', '复选框', 'control', 300, 240),
    node('n_submit', '提交按钮', 'control', 450, 240),
    node('n_footer', '页脚链接', 'control', 90, 320),
    node('n_ad', '广告关闭按钮', 'control', 600, 180),
    node('n_banner', '悬浮横幅', 'region', 480, 320, { w: 300, h: 90 }),
    node('n_banner_btn', '横幅按钮', 'control', 560, 340),
    node('n_trap', '陷阱按钮', 'control', 620, 260)
  ]
  const edges = [
    edge('e1', 'n_logo', 'n_search', 'tab'),
    edge('e2', 'n_search', 'n_help', 'tab'),
    edge('e2b', 'n_search', 'n_help', 'tab'),
    edge('e3', 'n_help', 'n_article', 'tab'),
    edge('e4', 'n_article', 'n_input', 'tab'),
    edge('e5', 'n_input', 'n_checkbox', 'tab'),
    edge('e6', 'n_checkbox', 'n_submit', 'tab'),
    edge('e7', 'n_submit', 'n_footer', 'tab'),
    edge('e8', 'n_footer', 'n_ad', 'tab'),
    edge('e9', 'n_trap', 'n_trap', 'tab'),
    edge('s1', 'n_search', 'n_logo', 'shift'),
    edge('s2', 'n_help', 'n_search', 'shift'),
    edge('s3', 'n_article', 'n_help', 'shift'),
    edge('s4', 'n_input', 'n_article', 'shift'),
    edge('s5', 'n_checkbox', 'n_input', 'shift'),
    edge('s6', 'n_submit', 'n_checkbox', 'shift'),
    edge('s7', 'n_footer', 'n_submit', 'shift'),
    edge('s8', 'n_ad', 'n_footer', 'shift'),
    edge('s9', 'n_trap', 'n_trap', 'shift')
  ]
  return createGraph({
    id: 'g_normal',
    name: '普通页面',
    nodes,
    edges,
    entryNodeId: 'n_logo'
  })
}

export function buildNestedModalGraph() {
  const nodes = [
    node('m_nav', '顶部导航栏', 'region', 40, 40, { w: 760, h: 70 }),
    node('m_logo', 'Logo', 'control', 70, 58),
    node('m_open_settings', '设置按钮', 'control', 300, 58),
    node('m_open_dialog', '打开对话框按钮', 'control', 540, 58),
    node('m_page_link', '页内链接', 'control', 70, 160),
    node('m_settings', '设置弹窗', 'modal', 220, 200, { w: 400, h: 220 }),
    node('m_s_tab1', '设置项 A', 'control', 250, 240, { group: 'm_settings' }),
    node('m_s_tab2', '设置项 B', 'control', 430, 240, { group: 'm_settings' }),
    node('m_s_confirm', '确认修改按钮', 'control', 250, 320, { group: 'm_settings' }),
    node('m_s_close', '关闭按钮', 'control', 470, 320, { group: 'm_settings' }),
    node('m_confirm', '二次确认弹窗', 'modal', 300, 460, { w: 300, h: 150 }),
    node('m_c_ok', '确定', 'control', 330, 500, { group: 'm_confirm' }),
    node('m_c_cancel', '取消', 'control', 470, 500, { group: 'm_confirm' }),
    node('m_orphan', '孤立的隐藏弹窗', 'modal', 60, 460, { w: 180, h: 110 })
  ]
  const edges = [
    edge('me1', 'm_logo', 'm_open_settings', 'tab'),
    edge('me2', 'm_open_settings', 'm_open_dialog', 'tab'),
    edge('me3', 'm_open_dialog', 'm_page_link', 'tab'),
    edge('ms1', 'm_open_settings', 'm_logo', 'shift'),
    edge('ms2', 'm_open_dialog', 'm_open_settings', 'shift'),
    edge('ms3', 'm_page_link', 'm_open_dialog', 'shift'),
    edge('menter1', 'm_open_settings', 'm_s_tab1', 'enter'),
    edge('mback1', 'm_s_close', 'm_open_settings', 'back'),
    edge('mte1', 'm_s_tab1', 'm_s_tab2', 'tab'),
    edge('mte2', 'm_s_tab2', 'm_s_confirm', 'tab'),
    edge('mte3', 'm_s_confirm', 'm_s_close', 'tab'),
    edge('mse1', 'm_s_tab2', 'm_s_tab1', 'shift'),
    edge('menter2', 'm_s_confirm', 'm_c_ok', 'enter'),
    edge('mte4', 'm_c_ok', 'm_c_cancel', 'tab'),
    edge('mte5', 'm_c_cancel', 'm_c_ok', 'tab'),
    edge('mse2', 'm_c_cancel', 'm_c_ok', 'shift'),
    edge('mse3', 'm_c_ok', 'm_c_cancel', 'shift')
  ]
  return createGraph({
    id: 'g_nested',
    name: '嵌套弹窗',
    nodes,
    edges,
    entryNodeId: 'm_logo'
  })
}

export function buildDrawerGraph() {
  const nodes = [
    node('d_toolbar', '工具栏', 'region', 40, 40, { w: 700, h: 80 }),
    node('d_menu', '菜单按钮', 'control', 70, 60),
    node('d_search', '搜索框', 'control', 260, 60),
    node('d_open_drawer', '打开抽屉按钮', 'control', 470, 60),
    node('d_content', '页面正文', 'region', 40, 160, { w: 700, h: 160 }),
    node('d_link1', '正文链接 A', 'control', 70, 190),
    node('d_link2', '正文链接 B', 'control', 260, 190),
    node('d_drawer', '侧边抽屉', 'drawer', 620, 160, { w: 300, h: 360 }),
    node('d_d_tab1', '抽屉链接 A', 'control', 650, 200, { group: 'd_drawer' }),
    node('d_d_tab2', '抽屉链接 B', 'control', 650, 270, { group: 'd_drawer' }),
    node('d_d_input', '抽屉表单', 'control', 650, 340, { group: 'd_drawer' }),
    node('d_d_close', '关闭抽屉按钮', 'control', 650, 430, { group: 'd_drawer' }),
    node('d_modal', '抽屉内弹窗', 'modal', 260, 380, { w: 260, h: 130 }),
    node('d_m_ok', '弹窗确定', 'control', 290, 420, { group: 'd_modal' }),
    node('d_ghost', '不可达弹窗', 'modal', 40, 380, { w: 180, h: 110 })
  ]
  const edges = [
    edge('de1', 'd_menu', 'd_search', 'tab'),
    edge('de2', 'd_search', 'd_open_drawer', 'tab'),
    edge('de3', 'd_open_drawer', 'd_link1', 'tab'),
    edge('de4', 'd_link1', 'd_link2', 'tab'),
    edge('ds1', 'd_search', 'd_menu', 'shift'),
    edge('ds2', 'd_open_drawer', 'd_search', 'shift'),
    edge('ds3', 'd_link1', 'd_open_drawer', 'shift'),
    edge('ds4', 'd_link2', 'd_link1', 'shift'),
    edge('denter1', 'd_open_drawer', 'd_d_tab1', 'enter'),
    edge('dback1', 'd_d_close', 'd_open_drawer', 'back'),
    edge('dte1', 'd_d_tab1', 'd_d_tab2', 'tab'),
    edge('dte2', 'd_d_tab2', 'd_d_input', 'tab'),
    edge('dte3', 'd_d_input', 'd_d_close', 'tab'),
    edge('dse1', 'd_d_tab2', 'd_d_tab1', 'shift'),
    edge('dse2', 'd_d_input', 'd_d_tab2', 'shift'),
    edge('dse3', 'd_d_close', 'd_d_input', 'shift'),
    edge('denter2', 'd_d_tab2', 'd_m_ok', 'enter'),
    edge('dte4', 'd_m_ok', 'd_m_ok', 'tab')
  ]
  return createGraph({
    id: 'g_drawer',
    name: '侧边抽屉',
    nodes,
    edges,
    entryNodeId: 'd_menu'
  })
}

export const sampleBuilders = [
  buildNormalPageGraph,
  buildNestedModalGraph,
  buildDrawerGraph
]
