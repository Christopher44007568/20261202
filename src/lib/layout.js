// 确定性布局：每个主题一列，列内节点纵向均匀分布。
// 不依赖力导向模拟，保证筛选切换时位置稳定、状态可预期。
const COL_WIDTH = 320;
const ROW_HEIGHT = 84;
const PAD_X = 120;
const PAD_Y = 90;

export function computeLayout(view) {
  const positions = new Map();
  const byTopic = new Map(view.topics.map((t) => [t.id, []]));
  for (const p of view.papers) {
    if (!byTopic.has(p.topicId)) byTopic.set(p.topicId, []);
    byTopic.get(p.topicId).push(p);
  }

  const columns = view.topics.filter((t) => (byTopic.get(t.id) ?? []).length > 0);
  let maxRows = 1;
  columns.forEach((topic, col) => {
    const nodes = byTopic.get(topic.id);
    maxRows = Math.max(maxRows, nodes.length);
    nodes.forEach((p, row) => {
      positions.set(p.id, {
        x: PAD_X + col * COL_WIDTH,
        y: PAD_Y + row * ROW_HEIGHT,
        topic,
      });
    });
  });

  return {
    positions,
    columns,
    width: Math.max(640, PAD_X * 2 + Math.max(0, columns.length - 1) * COL_WIDTH),
    height: Math.max(360, PAD_Y * 1.4 + maxRows * ROW_HEIGHT),
  };
}
