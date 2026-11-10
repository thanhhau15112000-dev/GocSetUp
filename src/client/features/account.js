import { getSession, getAuthToken, deleteAccount } from './auth-storage.js';
import { clearLegacyPurchaseHistory, readLegacyPurchaseHistory } from './orders.js';
import { renderPurchaseHistory } from '../components/account-page.js';
import { initializeAvatar } from './avatar.js';

export function initializeAccountPage() {
  const history = document.querySelector('[data-purchase-history]');
  if (!history) return;
  let disposed = false;

  async function loadPurchaseHistory() {
    const token = getAuthToken();
    const session = getSession();
    if (!session) return;
    if (!token) { history.innerHTML = renderPurchaseHistory([]); return; }
    try {
      const legacy = readLegacyPurchaseHistory(session.email);
      if (legacy.length) {
        const moved = await fetch('/api/account/orders/import-legacy', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ orders: legacy }),
        });
        const movedPayload = await moved.json().catch(() => ({}));
        if (moved.ok && movedPayload.rejected === 0) clearLegacyPurchaseHistory(session.email);
      }
      const response = await fetch('/api/account/orders', {
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Không tải được lịch sử mua hàng.');
      if (!disposed) history.innerHTML = renderPurchaseHistory(Array.isArray(payload.orders) ? payload.orders : []);
    } catch (error) {
      if (!disposed) {
        const notice = document.createElement('p');
        notice.className = 'border-y border-line py-8 text-sm text-sale';
        notice.setAttribute('role', 'alert');
        notice.textContent = error.message || 'Không tải được lịch sử mua hàng. Thử tải lại trang.';
        history.replaceChildren(notice);
      }
    }
  }

  const cleanupAvatar = initializeAvatar();
  void loadPurchaseHistory();

  const dialog = document.querySelector('[data-delete-dialog]');
  const form = document.querySelector('[data-delete-form]');
  const open = document.querySelector('[data-delete-open]');
  const cancel = document.querySelector('[data-delete-cancel]');
  const showDelete = () => { if (dialog && !dialog.open && window.location.hash.includes('delete=1')) dialog.showModal(); };
  open?.addEventListener('click', () => dialog?.showModal());
  cancel?.addEventListener('click', () => dialog?.close());
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('[type=submit]');
    const feedback = form.querySelector('[data-delete-feedback]');
    button.disabled = true; feedback.textContent = 'Đang xử lý…';
    const result = await deleteAccount(String(new FormData(form).get('password') || ''));
    if (result.ok) { dialog.close(); window.location.hash = '#overview'; return; }
    feedback.textContent = result.message; button.disabled = false;
  });
  window.addEventListener('hashchange', showDelete);
  showDelete();
  return () => {
    disposed = true;
    cleanupAvatar();
    window.removeEventListener('hashchange', showDelete);
  };
}
