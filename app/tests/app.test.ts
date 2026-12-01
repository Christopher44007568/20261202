import { beforeEach, describe, expect, it } from 'vitest';
import { mount, unmount } from 'svelte';
import App from '../src/App.svelte';
import { ui } from '../src/lib/store';
import { loadUiState } from '../src/lib/storage';

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe('App smoke test', () => {
  it('mounts and renders the workspace shell', async () => {
    const target = document.createElement('div');
    document.body.appendChild(target);
    const app = mount(App, { target });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(target.querySelector('h1')?.textContent).toContain('采访笔记工作区');
    expect(target.querySelector('aside')).not.toBeNull();
    expect(target.querySelector('.filters')).not.toBeNull();
    await unmount(app);
    target.remove();
  });

  it('restores filters from session storage on remount', async () => {
    window.sessionStorage.setItem(
      'inw:ui',
      JSON.stringify({
        filters: { query: '补贴', tags: ['经济'], onlyNeedsVerify: true },
        selectedInterviewId: null,
        cursors: {},
        scroll: { list: 0, editor: 0 },
        focusedNoteId: null
      })
    );
    ui.set(loadUiState());
    const target = document.createElement('div');
    document.body.appendChild(target);
    const app = mount(App, { target });
    await new Promise((resolve) => setTimeout(resolve, 20));
    const search = target.querySelector<HTMLInputElement>('input[type="search"]');
    expect(search?.value).toBe('补贴');
    const verify = target.querySelector<HTMLInputElement>('.verify input[type="checkbox"]');
    expect(verify?.checked).toBe(true);
    await unmount(app);
    target.remove();
  });
});
