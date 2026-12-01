import { useReviewStore } from './useReviewStore'

/** 单例：跨标签页与组件共享同一份本地状态。 */
export const store = useReviewStore()

export type ReviewStore = ReturnType<typeof useReviewStore>
