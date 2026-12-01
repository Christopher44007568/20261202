import { useEffect } from 'react'
import { Icon } from './Icon'

export interface ToastMessage {
  id: number
  tone: 'success' | 'error' | 'info'
  title: string
  description?: string
}

interface ToastProps {
  toast: ToastMessage | null
  onDismiss: () => void
}

export function Toast({ toast, onDismiss }: ToastProps) {
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(onDismiss, 4200)
    return () => window.clearTimeout(timer)
  }, [onDismiss, toast])

  if (!toast) return null
  const icon = toast.tone === 'success' ? 'check' : toast.tone === 'error' ? 'alert' : 'info'

  return (
    <div className={`toast ${toast.tone}`} role="status" aria-live="polite">
      <span className="toast-icon">
        <Icon name={icon} size={16} />
      </span>
      <div>
        <strong>{toast.title}</strong>
        {toast.description && <span>{toast.description}</span>}
      </div>
      <button type="button" onClick={onDismiss} aria-label="关闭提示">
        <Icon name="x" size={14} />
      </button>
    </div>
  )
}
