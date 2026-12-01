import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from "react";
import { createInitialState, reducer } from "./reducer.ts";
import { selectAlignment, selectPreview } from "./selectors.ts";
import type { AppAction, AppState } from "./types.ts";

const STORAGE_KEY = "changeover-simulator:v1";

interface PersistedPayload {
  state: AppState;
  savedAt: string;
}

function loadInitialState(): AppState {
  const fallback = createInitialState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as PersistedPayload;
    const state = parsed.state;
    // 结构校验：缺字段则回退到初始状态，避免脏数据导致崩溃。
    if (!state || typeof state !== "object" || !state.routes || !state.view || !Array.isArray(state.locks)) {
      return fallback;
    }
    return {
      ...fallback,
      ...state,
      // 派生物在加载后由 memo 重新计算，缓存保留用于命中。
      alignment: null,
      preview: null,
      scheduleCache: state.scheduleCache ?? {},
      past: state.past ?? [],
      future: state.future ?? [],
    };
  } catch {
    return fallback;
  }
}

interface AppContextValue {
  state: AppState;
  dispatch: React.Dispatch<AppAction>;
  canUndo: boolean;
  canRedo: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, loadInitialState);
  const cacheRef = useRef(state.scheduleCache);

  // 预览与对齐均为派生数据：通过 memo 缓存，state 未变时不重算。
  const alignment = useMemo(() => selectAlignment(state), [state]);
  const previewSelection = useMemo(() => selectPreview({ ...state, scheduleCache: cacheRef.current }), [state]);
  cacheRef.current = previewSelection.cache;

  const enrichedState = useMemo<AppState>(
    () => ({
      ...state,
      alignment,
      preview: previewSelection.preview,
      scheduleCache: previewSelection.cache,
    }),
    [state, alignment, previewSelection],
  );

  useEffect(() => {
    const payload: PersistedPayload = { state: enrichedState, savedAt: new Date().toISOString() };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // 存储配额不足或隐私模式下静默降级，内存状态仍然可用。
    }
  }, [enrichedState]);

  const value = useMemo<AppContextValue>(
    () => ({
      state: enrichedState,
      dispatch,
      canUndo: enrichedState.past.length > 0,
      canRedo: enrichedState.future.length > 0,
    }),
    [enrichedState],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp 必须在 AppProvider 内使用");
  return context;
}

export { STORAGE_KEY };
