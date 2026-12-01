import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icons";

function Modal({ children, onClose, labelledBy, className = "" }) {
  const panelRef = useRef(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    panelRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-labelledby={labelledBy}
        aria-modal="true"
        className={`modal-panel ${className}`}
        ref={panelRef}
        role="dialog"
        tabIndex="-1"
      >
        <button
          aria-label="关闭对话框"
          className="modal-close icon-button"
          onClick={onClose}
          type="button"
        >
          <Icon name="close" size={19} />
        </button>
        {children}
      </section>
    </div>,
    document.body,
  );
}

export default Modal;
