import { mount } from 'svelte';
import App from './App.svelte';
import { store } from './lib/store.svelte.ts';
import { CHECKLIST_ITEMS } from './lib/catalog';
import './app.css';

const target = document.getElementById('app');
if (!target) throw new Error('缺少 #app 挂载节点');

mount(App, { target });

// 本地自动化 / 自查句柄：不连接任何后端或模型接口
(window as unknown as { __checklist?: unknown }).__checklist = { store, CHECKLIST_ITEMS };
