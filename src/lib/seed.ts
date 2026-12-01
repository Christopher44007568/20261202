import type { QuizState } from './types';

/** 演示数据：覆盖题型、分值、条件跳转与分组循环 */
export function createSeedState(): QuizState {
  const g1 = 'grp_intro';
  const g2 = 'grp_skill';
  const g3 = 'grp_extra';
  const q1 = 'q_welcome';
  const q2 = 'q_single';
  const q3 = 'q_multi';
  const q4 = 'q_judge';
  const q5 = 'q_fill';
  const q6 = 'q_branch';

  return {
    groups: [
      { id: g1, name: '入职基础', repeat: false, questionIds: [q1, q2] },
      { id: g2, name: '技能考核', repeat: false, questionIds: [q3, q4, q5] },
      { id: g3, name: '加分挑战', repeat: false, questionIds: [q6] }
    ],
    questions: {
      [q1]: {
        id: q1,
        type: 'single',
        title: '你是否已完成新员工入职培训？',
        score: 5,
        groupId: g1,
        options: [
          { id: 'o_yes', label: '已完成', correct: true },
          { id: 'o_no', label: '未完成' }
        ],
        jumps: [{ trigger: 'o_no', target: q5 }]
      },
      [q2]: {
        id: q2,
        type: 'single',
        title: '公司考勤系统的入口是？',
        score: 10,
        groupId: g1,
        options: [
          { id: 'o_a', label: '内部 OA 门户', correct: true },
          { id: 'o_b', label: '外部招聘网站' },
          { id: 'o_c', label: '即时通讯群公告' }
        ],
        jumps: []
      },
      [q3]: {
        id: q3,
        type: 'multiple',
        title: '以下哪些属于信息安全规范？（多选）',
        score: 15,
        groupId: g2,
        options: [
          { id: 'o_m1', label: '离开工位锁屏', correct: true },
          { id: 'o_m2', label: '密码写在便利贴上', correct: false },
          { id: 'o_m3', label: '定期更换密码', correct: true }
        ],
        jumps: []
      },
      [q4]: {
        id: q4,
        type: 'judge',
        title: '判断题：公共 Wi-Fi 下可以直接登录内网系统。',
        score: 10,
        groupId: g2,
        options: [
          { id: 'o_t', label: '正确' },
          { id: 'o_f', label: '错误', correct: true }
        ],
        jumps: []
      },
      [q5]: {
        id: q5,
        type: 'fill',
        title: '请填写本课程的名称（培训测验）。',
        score: 10,
        groupId: g2,
        options: [],
        answer: '培训测验',
        jumps: []
      },
      [q6]: {
        id: q6,
        type: 'single',
        title: '挑战题：发生数据泄露时第一时间应？',
        score: 20,
        groupId: g3,
        options: [
          { id: 'o_r1', label: '上报安全团队并保留现场', correct: true },
          { id: 'o_r2', label: '自行删除痕迹' }
        ],
        jumps: []
      }
    }
  };
}
