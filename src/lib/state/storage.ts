import type { WorkbenchEvent, WorkbenchState } from '../core/types';
import { deepClone } from '../core/clone';

export interface StateStorage {
  loadState(): WorkbenchState | null;
  saveState(state: WorkbenchState): void;
  loadEventLog(): WorkbenchEvent[];
  appendEvent(event: WorkbenchEvent): void;
}

const STATE_KEY = 'hall-maintenance.state';
const EVENT_LOG_KEY = 'hall-maintenance.event-log';

export function createLocalStorageStorage(): StateStorage {
  return {
    loadState() {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) {
        return null;
      }
      return JSON.parse(raw) as WorkbenchState;
    },
    saveState(state) {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    },
    loadEventLog() {
      const raw = localStorage.getItem(EVENT_LOG_KEY);
      if (!raw) {
        return [];
      }
      return JSON.parse(raw) as WorkbenchEvent[];
    },
    appendEvent(event) {
      const events = this.loadEventLog();
      events.push(event);
      const trimmed = events.slice(-1000);
      localStorage.setItem(EVENT_LOG_KEY, JSON.stringify(trimmed));
    }
  };
}

export function createMemoryStorage(
  initialState?: WorkbenchState,
  initialEvents?: WorkbenchEvent[]
): StateStorage {
  let state = initialState ? deepClone(initialState) : null;
  let events = initialEvents ? deepClone(initialEvents) : [];

  return {
    loadState() {
      return state ? deepClone(state) : null;
    },
    saveState(nextState) {
      state = deepClone(nextState);
    },
    loadEventLog() {
      return deepClone(events);
    },
    appendEvent(event) {
      events = [...events, deepClone(event)];
    }
  };
}
