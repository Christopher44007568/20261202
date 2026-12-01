import { HistoryList } from "./DetailPanel";
import Icon from "./Icons";
import Modal from "./Modal";

function HistoryDialog({ logs, onClose }) {
  return (
    <Modal className="history-modal" labelledBy="history-title" onClose={onClose}>
      <header className="modal-header">
        <span className="modal-icon"><Icon name="history" size={22} /></span>
        <div>
          <span className="eyebrow">本地审计</span>
          <h2 id="history-title">操作记录</h2>
          <p>每次合并与拆分都会追加记录，底层概念不会被覆盖。</p>
        </div>
      </header>
      <div className="history-modal-body">
        <HistoryList logs={logs} />
      </div>
      <footer className="modal-footer">
        <p className="history-footnote">
          共 {logs.length} 条记录 · 保存在当前浏览器
        </p>
        <button className="secondary-button" onClick={onClose} type="button">
          关闭
        </button>
      </footer>
    </Modal>
  );
}

export default HistoryDialog;
