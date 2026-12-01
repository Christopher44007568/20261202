import { Store } from './core/store.ts';

/** 全局唯一 Store，供所有组件共享同一份本地数据。 */
export const store = new Store();
