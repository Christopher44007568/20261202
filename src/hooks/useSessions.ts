import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { pauseClock, resumeClock } from '../core/clock';
import { createId } from '../core/id';
import {
  addParticipant,
  appendEvent,
  createSession,
  renameParticipant,
  switchParticipant,
  type NewEventInput,
} from '../core/recorder';
import {
  exportSessionsToJson,
  importSessionsFromJson,
  loadSessions,
  saveSessions,
} from '../core/storage';
import type { Participant, SessionState } from '../core/types';

function touch(session: SessionState, nowWall: number): SessionState {
  return { ...session, updatedAt: new Date(nowWall).toISOString() };
}

export function useSessions() {
  const [sessions, setSessions] = useState<SessionState[]>(() => loadSessions());
  const [activeId, setActiveId] = useState<string | null>(
    () => loadSessions()[0]?.id ?? null,
  );

  useEffect(() => {
    saveSessions(sessions);
  }, [sessions]);

  const activeSession = useMemo(
    () => sessions.find((session) => session.id === activeId) ?? null,
    [sessions, activeId],
  );

  const patchActive = useCallback(
    (updater: (session: SessionState) => SessionState) => {
      setSessions((current) =>
        current.map((session) =>
          session.id === activeId ? updater(session) : session,
        ),
      );
    },
    [activeId],
  );

  const newSession = useCallback((title: string) => {
    const session = createSession(title, Date.now());
    setSessions((current) => [...current, session]);
    setActiveId(session.id);
  }, []);

  const removeSession = useCallback(
    (id: string) => {
      setSessions((current) => {
        const next = current.filter((session) => session.id !== id);
        if (activeId === id) {
          setActiveId(next[0]?.id ?? null);
        }
        return next;
      });
    },
    [activeId],
  );

  const renameSession = useCallback(
    (title: string) => {
      const trimmed = title.trim();
      if (!trimmed) {
        return;
      }
      patchActive((session) => touch({ ...session, title: trimmed }, Date.now()));
    },
    [patchActive],
  );

  const pause = useCallback(() => {
    patchActive((session) => ({
      ...session,
      clock: pauseClock(session.clock, Date.now()),
    }));
  }, [patchActive]);

  const resume = useCallback(() => {
    patchActive((session) => ({
      ...session,
      clock: resumeClock(session.clock, Date.now()),
    }));
  }, [patchActive]);

  const record = useCallback(
    (input: NewEventInput) => {
      patchActive((session) => appendEvent(session, input, Date.now()));
    },
    [patchActive],
  );

  const addSubject = useCallback(
    (name: string): Participant | null => {
      if (!activeSession) {
        return null;
      }
      const result = addParticipant(activeSession, name, Date.now());
      patchActive(() => result.session);
      return result.participant;
    },
    [activeSession, patchActive],
  );

  const selectSubject = useCallback(
    (participantId: string) => {
      patchActive((session) => switchParticipant(session, participantId, Date.now()));
    },
    [patchActive],
  );

  const renameSubject = useCallback(
    (participantId: string, name: string) => {
      patchActive((session) =>
        renameParticipant(session, participantId, name, Date.now()),
      );
    },
    [patchActive],
  );

  const exportJson = useCallback(() => {
    const blob = new Blob([exportSessionsToJson(sessions)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `usability-sessions-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }, [sessions]);

  const importJson = useCallback((file: File): Promise<void> => {
    return file.text().then((text) => {
      const imported = importSessionsFromJson(text);
      setSessions((current) => {
        const known = new Set(current.map((session) => session.id));
        const fresh = imported.map((session) =>
          known.has(session.id) ? { ...session, id: createId() } : session,
        );
        return [...current, ...fresh];
      });
    });
  }, []);

  return {
    sessions,
    activeId,
    activeSession,
    setActiveId,
    newSession,
    removeSession,
    renameSession,
    pause,
    resume,
    record,
    addSubject,
    selectSubject,
    renameSubject,
    exportJson,
    importJson,
  };
}
