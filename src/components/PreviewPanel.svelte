<script lang="ts">
  import { quizStore } from '../lib/store.svelte';
  import { PreviewSession, type AnswerInput } from '../lib/preview';
  import type { Question } from '../lib/types';
  import { END, JUMP_TARGET_LABELS, NEXT, QUESTION_TYPE_LABELS } from '../lib/types';

  let { onBack }: { onBack: () => void } = $props();

  let session = $state<PreviewSession>(new PreviewSession($state.snapshot(quizStore.state)));
  let selected = $state<string[]>([]);
  let textAnswer = $state('');

  const step = $derived(session.current);
  const question = $derived(step?.question ?? null);
  const group = $derived(
    question ? quizStore.state.groups.find((item) => item.id === question.groupId) : undefined
  );

  function restart(): void {
    session = new PreviewSession($state.snapshot(quizStore.state));
    selected = [];
    textAnswer = '';
  }

  function toggleOption(optionId: string, type: Question['type']): void {
    if (type === 'multiple') {
      selected = selected.includes(optionId)
        ? selected.filter((id) => id !== optionId)
        : [...selected, optionId];
    } else {
      selected = [optionId];
    }
  }

  function submit(): void {
    if (!question) return;
    const answer: AnswerInput =
      question.type === 'fill' ? { text: textAnswer } : { selected: [...selected] };
    session.answer(answer);
    selected = [];
    textAnswer = '';
  }

  function targetLabel(target: string): string {
    if (target === NEXT || target === END) return JUMP_TARGET_LABELS[target];
    return quizStore.state.questions[target]?.title || target;
  }
</script>

<section class="preview">
  <div class="preview-head">
    <button onclick={onBack}>← 返回编排</button>
    <h2>学员视图预览</h2>
    <button onclick={restart}>重新开始</button>
  </div>

  <div class="preview-grid">
    <div class="stage">
      {#if question && step}
        <article class="question-view">
          <div class="q-meta">
            <span class="badge">{QUESTION_TYPE_LABELS[question.type]}</span>
            <span class="badge">{question.score} 分</span>
            {#if group}<span class="badge">{group.name}</span>{/if}
            {#if step.visit > 1}<span class="badge repeat">第 {step.visit} 次进入（分组循环）</span>{/if}
          </div>
          <h3>{question.title || '未命名题目'}</h3>

          {#if question.type === 'fill'}
            <input
              placeholder="请输入答案"
              bind:value={textAnswer}
              onkeydown={(event) => event.key === 'Enter' && submit()}
            />
          {:else}
            <div class="answer-options">
              {#each question.options as option (option.id)}
                <label class:checked={selected.includes(option.id)}>
                  <input
                    type={question.type === 'multiple' ? 'checkbox' : 'radio'}
                    name="preview_answer"
                    checked={selected.includes(option.id)}
                    onchange={() => toggleOption(option.id, question.type)}
                  />
                  <span>{option.label}</span>
                </label>
              {/each}
            </div>
          {/if}

          <div class="submit-row">
            <button class="primary" onclick={submit} disabled={question.type !== 'fill' && selected.length === 0}>
              提交并进入下一题
            </button>
          </div>
        </article>
      {:else}
        <article class="result">
          <h3>测验完成</h3>
          <p class="score-line">
            得分 <strong>{session.result.totalScore}</strong> / {session.result.maxScore}
          </p>
          {#if session.result.stoppedByLoopGuard}
            <p class="guard-tip">检测到答题路径循环，已按保护规则自动终止（同一题最多进入 3 次）。</p>
          {/if}
          <button class="primary" onclick={restart}>再答一次</button>
        </article>
      {/if}
    </div>

    <aside class="trace">
      <h3>实际答题路径</h3>
      <p class="sub">与编排配置实时一致，含条件跳转与分组循环</p>
      <ol>
        {#each session.result.path as record, index (index)}
          {@const q = quizStore.state.questions[record.questionId]}
          <li>
            <div class="trace-main">
              <span class="seq">{index + 1}</span>
              <span class="trace-title">{q?.title || record.questionId}</span>
              {#if record.visit > 1}<span class="badge repeat">×{record.visit}</span>{/if}
            </div>
            <div class="trace-target">→ {targetLabel(record.resolvedTarget)} · 得 {record.earned} 分</div>
          </li>
        {/each}
      </ol>
      {#if session.result.path.length === 0}
        <div class="empty">提交答案后这里会展示逐步路径</div>
      {/if}
    </aside>
  </div>
</section>

<style>
  .preview-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 14px;
  }
  h2 {
    margin: 0;
    font-size: 17px;
  }
  .preview-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 340px;
    gap: 18px;
    align-items: start;
  }
  @media (max-width: 1080px) {
    .preview-grid {
      grid-template-columns: 1fr;
    }
  }
  .question-view,
  .result,
  .trace {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 20px;
  }
  .q-meta {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 12px;
  }
  h3 {
    margin: 0 0 16px;
    font-size: 18px;
    line-height: 1.5;
  }
  .answer-options {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .answer-options label {
    display: flex;
    gap: 10px;
    align-items: center;
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 12px 14px;
    cursor: pointer;
    width: 100%;
  }
  .answer-options label.checked {
    border-color: var(--primary);
    background: var(--primary-soft);
  }
  .answer-options input {
    width: auto;
  }
  .submit-row {
    margin-top: 18px;
  }
  .score-line {
    font-size: 22px;
  }
  .score-line strong {
    color: var(--primary);
    font-size: 30px;
  }
  .guard-tip {
    color: var(--warning);
    background: var(--warning-soft);
    padding: 10px 12px;
    border-radius: 8px;
    font-size: 13px;
  }
  .trace {
    position: sticky;
    top: 16px;
    max-height: calc(100vh - 40px);
    overflow: auto;
  }
  .trace h3 {
    font-size: 15px;
    margin-bottom: 4px;
  }
  .sub {
    font-size: 12px;
    color: var(--muted);
    margin: 0 0 12px;
  }
  ol {
    margin: 0;
    padding-left: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  li {
    border-left: 3px solid var(--primary);
    padding: 6px 10px;
    background: var(--bg);
    border-radius: 0 8px 8px 0;
  }
  .trace-main {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .seq {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: var(--primary);
    color: #fff;
    font-size: 12px;
    display: grid;
    place-items: center;
    flex: none;
  }
  .trace-title {
    font-size: 13px;
    font-weight: 600;
  }
  .trace-target {
    font-size: 12px;
    color: var(--muted);
    margin-top: 3px;
  }
  .empty {
    color: var(--muted);
    font-size: 13px;
  }
</style>
