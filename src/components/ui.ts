export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

let toastId = 0;

export function showToast(
  message: string,
  tone: 'default' | 'success' | 'warning' = 'default',
): void {
  const toast = document.createElement('div');
  toast.className = `toast toast--${tone}`;
  toast.dataset.toastId = String(++toastId);
  toast.setAttribute('role', 'status');
  toast.innerHTML = `<span class="toast__dot"></span><span>${escapeHtml(message)}</span>`;
  document.body.append(toast);
  window.setTimeout(() => toast.classList.add('toast--visible'), 20);
  window.setTimeout(() => {
    toast.classList.remove('toast--visible');
    window.setTimeout(() => toast.remove(), 260);
  }, 3200);
}
