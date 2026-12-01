import type { ObservationEvent } from '../types';
import { localDate } from '../lib/time';

export function createSeedEvents(now = new Date()): ObservationEvent[] {
  const date = localDate(now);
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const elapsedMinutes = Math.max(
    0,
    (now.getTime() - dayStart.getTime()) / 60_000,
  );
  const scale = Math.min(1, Math.max(0.08, (elapsedMinutes - 1) / 63));
  const seed = (
    index: number,
    minutesAgo: number,
    event: Omit<
      ObservationEvent,
      'id' | 'date' | 'occurredAt' | 'recordedAt'
    >,
  ): ObservationEvent => {
    const occurredAt = new Date(
      Math.max(
        dayStart.getTime(),
        now.getTime() - minutesAgo * scale * 60_000,
      ),
    ).toISOString();
    return {
      id: `seed-${now.getTime()}-${index}`,
      date,
      occurredAt,
      recordedAt: new Date(new Date(occurredAt).getTime() + 8_000).toISOString(),
      ...event,
    };
  };

  return [
    seed(1, 64, {
      title: '警报拉响，首轮人员开始疏散',
      detail:
        '警报覆盖办公楼 A、B 区。东侧楼梯二层节点出现短时拥堵，引导员已就位分流。',
      role: '现场指挥',
      category: '人员疏散',
      conclusion: '东侧楼梯拥堵约 40 秒后缓解，建议下次演练前调整引导员站位。',
      followUpStatus: '已闭环',
    }),
    seed(2, 52, {
      title: '行动不便人员完成转移',
      detail:
        '医疗组携轮椅抵达三层休息室，按预定路线将 2 名行动不便人员转移至南侧集合点。',
      role: '医疗救护',
      category: '医疗救护',
      conclusion: '转移用时 6 分 20 秒，建议在楼梯转角增设担架固定点。',
      followUpStatus: '待跟进',
    }),
    seed(3, 43, {
      title: '北侧集合点发现轻微擦伤',
      detail:
        '一名参演人员在撤离途中擦伤右臂。医疗组完成清创与包扎，伤情未升级。',
      role: '医疗救护',
      category: '医疗救护',
      conclusion: '现场处置完成，已登记伤情并通知所属单位。',
      followUpStatus: '已闭环',
    }),
    seed(4, 34, {
      title: '通信中继车完成架设',
      detail:
        '通信组在地下二层入口完成中继车架设，主信道信号强度恢复至 92%。',
      role: '通信保障',
      category: '通信保障',
      conclusion: '备用卫星链路保持待机，结束前需复核电池组剩余电量。',
      followUpStatus: '待跟进',
    }),
    seed(5, 22, {
      title: '搜救组报告 A 栋完成清空',
      detail:
        '搜索救援组逐层完成标记，A 栋 1—6 层全部清空，无人员滞留。',
      role: '搜索救援',
      category: '搜索救援',
      conclusion: '登记人数与撤离人数一致，可转入安全评估阶段。',
      followUpStatus: '已闭环',
    }),
    seed(6, 12, {
      title: '安全评估组发现临时用电风险',
      detail:
        '北侧集合点照明线路跨过疏散通道，线缆未做固定，存在绊倒风险。',
      role: '安全评估',
      category: '安全警戒',
      conclusion: '已临时调整通道并设置警示锥，演练后需复盘线路敷设方案。',
      followUpStatus: '需复盘',
    }),
    seed(7, 3, {
      title: '现场指挥宣布演练转入复盘阶段',
      detail:
        '各组长完成人员清点并提交观察记录，现场转入分区复盘。',
      role: '现场指挥',
      category: '指挥调度',
      conclusion: '等待各专项组提交改进项，17:00 前形成闭环清单。',
      followUpStatus: '待跟进',
    }),
  ];
}
