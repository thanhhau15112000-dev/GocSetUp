import { getSession } from './auth-storage.js';
import { renderPurchaseHistory } from '../components/account-page.js';

const purchaseHistoryKey = 'goc-setup:purchase-history:v1';

export function initializeAccountPage() {
  const history = document.querySelector('[data-purchase-history]');
  if (!history) return;

  function handleStorage(event) {
    if (event.key !== purchaseHistoryKey) return;
    const session = getSession();
    if (session) history.innerHTML = renderPurchaseHistory(session.email);
  }

  window.addEventListener('storage', handleStorage);
  return () => window.removeEventListener('storage', handleStorage);
}
