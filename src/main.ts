import { mount } from 'svelte';
import App from './App.svelte';
import './app.css';

const target = document.getElementById('app');
if (!target) throw new Error('挂载点 #app 不存在');

export default mount(App, { target });
