import { locateQuote } from './anchors';
import type {
  AnchorState,
  Note,
  NoteKind,
  Paragraph,
  Workspace,
  WorkspaceVersion
} from './types';

const CREATED_AT = '2026-12-02T00:15:00.000Z';

const paragraphs: Paragraph[] = [
  {
    id: 'p-01',
    label: 'P01',
    source:
      'تسعى البلدية إلى إعادة تأهيل الواجهة البحرية القديمة دون تغيير النسيج الاجتماعي للحي.',
    target:
      '市政部门希望修复旧海滨街区，同时不改变社区的社会结构。',
    sourceDir: 'rtl',
    targetDir: 'ltr'
  },
  {
    id: 'p-02',
    label: 'P02',
    source:
      'تبدأ المرحلة الأولى بتوثيق المباني ذات القيمة المعمارية، ثم إعداد خطة انتقاء للمقيمين والأنشطة التجارية.',
    target:
      '第一阶段从记录具有建筑价值的建筑开始，随后制定居民与商业活动的安置方案。',
    sourceDir: 'rtl',
    targetDir: 'ltr'
  },
  {
    id: 'p-03',
    label: 'P03',
    source:
      'أكد مدير المشروع أن «الاستدامة الثقافية» ليست شعارًا، بل معيار يومي لاتخاذ القرار.',
    target:
      '项目负责人强调，“文化可持续性”不是口号，而是日常决策的标准。',
    sourceDir: 'rtl',
    targetDir: 'ltr'
  },
  {
    id: 'p-04',
    label: 'P04',
    source:
      'ستُعقد ثلاث جلسات استماع عامة خلال الربع القادم، وستُنشر محاضرها على بوابة المشاركة المجتمعية.',
    target:
      '下个季度将举行三场公开听证会，会议记录将发布在社区参与门户上。',
    sourceDir: 'rtl',
    targetDir: 'ltr'
  },
  {
    id: 'p-05',
    label: 'P05',
    source:
      'يعمل الفريق مع جمعيات الحي على إنشاء أرشيف شفهي يضم شهادات السكان قبل بدء أعمال الهدم.',
    target:
      '团队正与社区协会合作建立口述档案，在拆除工程开始前收录居民证词。',
    sourceDir: 'rtl',
    targetDir: 'ltr'
  },
  {
    id: 'p-06',
    label: 'P06',
    source:
      'لم تُحدد ميزانية الترميم بعد، لكن التقديرات الأولية تشير إلى نحو 14 مليون دينار على مدى ثلاث سنوات.',
    target:
      '修复预算尚未确定，但初步估算显示，三年内约需 1400 万第纳尔。',
    sourceDir: 'rtl',
    targetDir: 'ltr'
  }
];

function anchorFor(
  paragraphId: string,
  field: 'source' | 'target',
  quote: string,
  state: AnchorState = 'matched'
) {
  const paragraph = paragraphs.find((item) => item.id === paragraphId);
  const text = paragraph?.[field] ?? '';
  const match = locateQuote(text, quote);

  return {
    paragraphId,
    field,
    quote,
    start: match?.start ?? 0,
    end: match?.end ?? 0,
    state
  };
}

function makeNote(
  id: string,
  paragraphId: string,
  kind: NoteKind,
  heading: string,
  body: string,
  field: 'source' | 'target',
  quote: string,
  status: 'current' | 'review' = 'current',
  anchorState: AnchorState = 'matched'
): Note {
  return {
    id,
    paragraphId,
    kind,
    heading,
    body,
    anchor: anchorFor(paragraphId, field, quote, anchorState),
    status,
    createdAt: '2026-12-02T00:28:00.000Z',
    updatedAt: '2026-12-02T01:18:00.000Z'
  };
}

const notes: Note[] = [
  makeNote(
    'n-01',
    'p-01',
    'term',
    'النسيج الاجتماعي → 社会结构',
    '与“社会肌理”区分；本报告统一译作“社会结构”，首次出现时可保留原词。',
    'source',
    'النسيج الاجتماعي'
  ),
  makeNote(
    'n-02',
    'p-02',
    'question',
    '“انتقاء”是否应译作“遴选”？',
    '此处兼有筛选与安置的意味。现有译法“安置”较自然，但需要项目经理确认是否与政策文件用语一致。',
    'source',
    'انتقاء'
  ),
  makeNote(
    'n-03',
    'p-03',
    'term',
    '“文化可持续性”还是“文化永续”？',
    '客户术语表采用“文化可持续性”，但上版标题使用“文化永续”。本段正文已统一，仍需二审确认。',
    'source',
    'الاستدامة الثقافية',
    'review',
    'stale'
  ),
  makeNote(
    'n-04',
    'p-04',
    'suggestion',
    '建议改为“公众参与平台”',
    '与市政门户站点的正式中文名称保持一致。此处不改变原意，仅统一对外称谓。',
    'target',
    '社区参与门户'
  ),
  makeNote(
    'n-05',
    'p-05',
    'term',
    'أرشيف شفهي → 口述档案',
    '不要译为“口头档案”；这里指系统采集、整理的社区记忆资料。',
    'source',
    'أرشيف شفهي'
  ),
  makeNote(
    'n-06',
    'p-05',
    'suggestion',
    '“收录”可改为“采集”',
    '动作主体是项目团队，用“采集居民证词”更准确，也能避免与“收录进档案”混淆。',
    'target',
    '收录居民证词'
  ),
  makeNote(
    'n-07',
    'p-06',
    'question',
    '请确认币种与金额单位',
    '原文只写“第纳尔”。需确认是科威特第纳尔还是巴林第纳尔，并在译文中补全；目前保留原数。',
    'source',
    '14 مليون دينار'
  ),
  makeNote(
    'n-08',
    'p-02',
    'term',
    '“安置方案”作为固定译法',
    '对应 انتقاء 的实施计划。建议加入项目术语库，后续段落保持一致。',
    'target',
    '安置方案'
  )
];

type ParagraphOverrides = Record<string, Partial<Paragraph>>;

function snapshot(
  id: string,
  label: string,
  description: string,
  createdAt: string,
  source: WorkspaceVersion['source'],
  overrides: ParagraphOverrides = {}
): WorkspaceVersion {
  return {
    id,
    label,
    description,
    createdAt,
    source,
    paragraphs: paragraphs.map((paragraph) => ({
      ...paragraph,
      ...(overrides[paragraph.id] ?? {})
    }))
  };
}

const versions: WorkspaceVersion[] = [
  snapshot(
    'v-03',
    '术语校订',
    '第 3 段改为“日常决策标准”，来源稿同步调整。',
    '2026-12-02T01:16:00.000Z',
    'edit',
    {
      'p-03': {
        source:
          'أكد مدير المشروع أن «الاستدامة الثقافية» ليست شعارًا، بل معيار يومي في اتخاذ القرارات.',
        target:
          '项目负责人强调，“文化可持续性”不是口号，而是决策时的日常标准。'
      }
    }
  ),
  snapshot(
    'v-02',
    '社区沟通稿',
    '第 2 段调整安置表述，第 4 段统一门户名称。',
    '2026-12-02T00:58:00.000Z',
    'edit',
    {
      'p-02': {
        target:
          '第一阶段从记录历史建筑开始，随后制定居民与商户的搬迁方案。'
      },
      'p-04': {
        source:
          'ستُعقد ثلاث جلسات استماع عامة خلال الربع القادم، وستُنشر محاضرها على بوابة المشاركة المجتمعية.',
        target:
          '下个季度将举行三场公开听证会，会议记录将发布在社区参与门户上。'
      }
    }
  ),
  snapshot(
    'v-01',
    '原始导入',
    '从 municipal_interview_03.ar 导入的初稿。',
    '2026-12-02T00:32:00.000Z',
    'import',
    {
      'p-01': {
        source:
          'تسعى البلدية إلى إعادة تأهيل الواجهة البحرية القديمة مع الحفاظ على النسيج الاجتماعي للحي.'
      },
      'p-05': {
        target:
          '团队正与社区协会合作建立口述档案，在拆除工程开始前收录居民的口述历史。'
      }
    }
  )
];

export function createSeedWorkspace(): Workspace {
  return structuredClone({
    schemaVersion: 1,
    document: {
      id: 'doc-bay-city',
      title: '海湾旧城改造 · 市政访谈',
      subtitle: '海湾城市更新局 / 社区沟通项目',
      client: '海湾城市更新局',
      projectCode: 'BC-24-017',
      sourceFile: 'municipal_interview_03.ar',
      sourceLanguage: {
        name: 'العربية',
        code: 'ar',
        dir: 'rtl'
      },
      targetLanguage: {
        name: '简体中文',
        code: 'zh',
        dir: 'ltr'
      },
      createdAt: CREATED_AT
    },
    paragraphs,
    notes,
    versions,
    revision: 7,
    activeParagraphId: 'p-03',
    lastSavedAt: '2026-12-02T01:35:00.000Z'
  });
}
