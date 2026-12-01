import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import App from '../App.svelte';

describe('应用冒烟（SSR 渲染）', () => {
  it('App 可无异常渲染并包含核心文案', () => {
    const { body } = render(App);
    expect(body).toContain('培训测验编排器');
    expect(body).toContain('题型卡片库');
    expect(body).toContain('问题定位');
  });
});
