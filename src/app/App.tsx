import { useState } from 'preact/hooks';
import { useSessions } from '../hooks/useSessions';
import { SessionList } from './SessionList';
import { RecorderView } from './RecorderView';
import { ReplayPanel } from './ReplayPanel';

export function App() {
  const store = useSessions();
  const [importError, setImportError] = useState<string | null>(null);
  const [replayCursorSeq, setReplayCursorSeq] = useState<number | null>(null);
  const [seekRequest, setSeekRequest] = useState<{ seq: number; nonce: number } | null>(
    null,
  );

  const handleImport = (file: File) => {
    setImportError(null);
    store
      .importJson(file)
      .then(() => undefined)
      .catch((error: unknown) => {
        setImportError(error instanceof Error ? error.message : '导入失败');
      });
  };

  return (
    <div class="app-shell">
      <header class="app-header">
        <div>
          <h1>可用性测试会话记录器</h1>
          <p class="subtitle">纯本地运行 · 暂停不计时 · 事件日志只追加</p>
        </div>
        <div class="header-actions">
          <button type="button" class="btn" onClick={() => store.newSession('新会话')}>
            新建会话
          </button>
          <button type="button" class="btn" onClick={store.exportJson}>
            导出 JSON
          </button>
          <label class="btn file-btn">
            导入 JSON
            <input
              type="file"
              accept="application/json,.json"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) {
                  handleImport(file);
                }
                event.currentTarget.value = '';
              }}
            />
          </label>
        </div>
      </header>

      {importError && (
        <div class="banner banner-error" role="alert">
          导入失败：{importError}
        </div>
      )}

      <div class="app-body">
        <SessionList
          sessions={store.sessions}
          activeId={store.activeId}
          onSelect={store.setActiveId}
          onRemove={store.removeSession}
        />
        <main class="workspace">
          {store.activeSession ? (
            <>
              <RecorderView
                session={store.activeSession}
                onPause={store.pause}
                onResume={store.resume}
                onRecord={store.record}
                onAddSubject={store.addSubject}
                onSelectSubject={store.selectSubject}
                onRenameSubject={store.renameSubject}
                onRenameSession={store.renameSession}
                replayCursorSeq={replayCursorSeq}
                onSeekFromLog={(event) =>
                  setSeekRequest({ seq: event.seq, nonce: Date.now() })
                }
              />
              <ReplayPanel
                session={store.activeSession}
                onCursorChange={setReplayCursorSeq}
                seekRequest={seekRequest}
              />
            </>
          ) : (
            <div class="empty-state">
              <p>还没有会话，点击「新建会话」开始一次可用性测试。</p>
              <p class="hint">所有数据仅保存在当前浏览器的 localStorage 中。</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
