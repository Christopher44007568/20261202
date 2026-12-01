<script lang="ts">
  import { workspace, ui, setUi, addInterview, addNote, ensureDraft } from './store';

  let showForm = false;
  let title = '';
  let name = '';
  let role = '';
  let organization = '';
  let date = new Date().toISOString().slice(0, 10);

  function select(id: string): void {
    setUi({ selectedInterviewId: id });
  }

  function create(): void {
    if (!title.trim() || !name.trim()) return;
    const interview = addInterview({ title: title.trim(), name: name.trim(), role, organization, date });
    title = '';
    name = '';
    role = '';
    organization = '';
    showForm = false;
    setUi({ selectedInterviewId: interview.id });
  }

  function newNote(): void {
    const interviewId = $ui.selectedInterviewId;
    if (!interviewId) return;
    const note = addNote(interviewId);
    ensureDraft(note);
    setUi({ focusedNoteId: note.id });
  }

  $: countByInterview = $workspace.notes.reduce<Record<string, number>>((acc, n) => {
    acc[n.interviewId] = (acc[n.interviewId] ?? 0) + 1;
    return acc;
  }, {});
</script>

<div class="sidebar">
  <div class="row">
    <h2>采访</h2>
    <button on:click={() => (showForm = !showForm)}>{showForm ? '取消' : '新建'}</button>
  </div>

  {#if showForm}
    <div class="form">
      <input placeholder="采访标题" bind:value={title} />
      <input placeholder="访谈对象姓名" bind:value={name} />
      <input placeholder="职务" bind:value={role} />
      <input placeholder="机构" bind:value={organization} />
      <input type="date" bind:value={date} />
      <button on:click={create} disabled={!title.trim() || !name.trim()}>创建</button>
    </div>
  {/if}

  <ul>
    {#each $workspace.interviews as interview (interview.id)}
      <li>
        <button
          class="item"
          class:active={$ui.selectedInterviewId === interview.id}
          on:click={() => select(interview.id)}
        >
          <span class="title">{interview.title}</span>
          <span class="meta">
            {interview.interviewee.name}
            {interview.interviewee.role ? `· ${interview.interviewee.role}` : ''}
            · {countByInterview[interview.id] ?? 0} 条笔记
          </span>
          {#if interview.mergedFrom.length > 0}
            <span class="merged">已合并 {interview.mergedFrom.length} 场</span>
          {/if}
        </button>
      </li>
    {/each}
  </ul>

  {#if $ui.selectedInterviewId}
    <button class="new-note" on:click={newNote}>+ 新建笔记</button>
  {/if}
</div>

<style>
  .row {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  h2 {
    font-size: 14px;
    margin: 0;
  }
  .form {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 8px 0;
  }
  .form input {
    padding: 6px 8px;
    border: 1px solid #cbd2d9;
    border-radius: 6px;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 8px 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .item {
    width: 100%;
    text-align: left;
    border: 1px solid transparent;
    background: none;
    border-radius: 8px;
    padding: 8px;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .item.active {
    background: #e8effd;
    border-color: #2563eb;
  }
  .title {
    font-weight: 600;
  }
  .meta {
    font-size: 12px;
    color: #6b7280;
  }
  .merged {
    font-size: 11px;
    color: #7c3aed;
  }
  .new-note {
    width: 100%;
    padding: 8px;
    border: 1px dashed #9aa5b1;
    border-radius: 8px;
    background: #fff;
    cursor: pointer;
  }
</style>
