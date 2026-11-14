import { getSession, getAuthToken, deleteAccount } from './auth-storage.js';
import { clearLegacyPurchaseHistory, readLegacyPurchaseHistory } from './orders.js';
import { renderOrderList, renderPurchaseHistory } from '../components/account-page.js';
import { initializeAvatar } from './avatar.js';
import { resetCatalog } from '../data/catalog.js';
import { loadShippingAddressChoices, renderShippingAddressFields, saveShippingAddress } from '../components/shipping-address.js';

export function initializeAccountPage() {
  const history = document.querySelector('[data-purchase-history]');
  let disposed = false;
  let loadingPurchaseHistory = false;
  let purchaseOrders = [];
  let activeOrderFilter = 'all';

  async function loadPurchaseHistory() {
    if (!history) return;
    if (loadingPurchaseHistory) return;
    loadingPurchaseHistory = true;
    const token = getAuthToken();
    const session = getSession();
    if (!session) { loadingPurchaseHistory = false; return; }
    const refreshButton = history.querySelector('[data-account-orders-refresh]');
    if (refreshButton) { refreshButton.disabled = true; refreshButton.textContent = 'Đang tải…'; }
    if (!token) {
      purchaseOrders = [];
      history.innerHTML = renderPurchaseHistory([]);
      loadingPurchaseHistory = false;
      return;
    }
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
      if (!disposed) {
        purchaseOrders = Array.isArray(payload.orders) ? payload.orders : [];
        history.querySelector('[data-account-orders-error]')?.remove();
        history.innerHTML = renderPurchaseHistory(purchaseOrders);
        selectOrderFilter(activeOrderFilter);
      }
    } catch (error) {
      if (!disposed) {
        let notice = history.querySelector('[data-account-orders-error]');
        if (!notice) {
          notice = document.createElement('p');
          notice.dataset.accountOrdersError = '';
          history.prepend(notice);
        }
        notice.className = 'mb-3 rounded-lg border border-line bg-surface px-4 py-3 text-sm text-sale';
        notice.setAttribute('role', 'alert');
        notice.textContent = error.message || 'Không tải được lịch sử mua hàng. Hãy thử làm mới.';
      }
    } finally {
      loadingPurchaseHistory = false;
      const currentButton = history.querySelector('[data-account-orders-refresh]');
      if (currentButton) { currentButton.disabled = false; currentButton.textContent = 'Làm mới'; }
    }
  }

  const cleanupAvatar = initializeAvatar();
  if (history) void loadPurchaseHistory();

  const addressForm = document.querySelector('[data-account-address-form]');
  const addressFields = addressForm?.querySelector('[data-account-address-fields]');
  const addressStatus = addressForm?.querySelector('[data-account-address-status]');
  const addressSave = addressForm?.querySelector('[data-account-address-save]');
  async function loadDefaultAddress() {
    if (!addressForm || !addressFields || !addressStatus) return;
    const token = getAuthToken();
    if (!token) { addressStatus.textContent = 'Đăng nhập lại để quản lý địa chỉ nhận hàng.'; return; }
    try {
      const response = await fetch('/api/account/address', {
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Không tải được địa chỉ nhận hàng.');
      if (disposed) return;
      addressFields.innerHTML = renderShippingAddressFields(payload.address || null);
      await loadShippingAddressChoices(addressFields, token, payload.address || null);
      addressStatus.textContent = payload.address ? 'Địa chỉ hiện tại đã được tải.' : 'Lưu địa chỉ mặc định để tiếp tục thanh toán.';
    } catch (error) {
      addressStatus.textContent = error.message || 'Không tải được địa chỉ nhận hàng.';
    }
  }
  void loadDefaultAddress();
  const handleAddressSubmit = async (event) => {
    event.preventDefault();
    if (!addressFields || !addressStatus || !addressSave) return;
    const controls = [...addressFields.querySelectorAll('input, select')];
    if (!controls.every((control) => control.reportValidity())) return;
    addressSave.disabled = true;
    addressStatus.textContent = 'Đang lưu địa chỉ…';
    try {
      await saveShippingAddress(addressFields, getAuthToken());
      if (!disposed) addressStatus.textContent = 'Đã lưu địa chỉ nhận hàng mặc định.';
    } catch (error) {
      if (!disposed) addressStatus.textContent = error.message || 'Không lưu được địa chỉ nhận hàng.';
    } finally {
      if (addressSave.isConnected) addressSave.disabled = false;
    }
  };
  addressForm?.addEventListener('submit', handleAddressSubmit);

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
  const reviewDialog = document.querySelector('[data-review-dialog]');
  const reviewForm = document.querySelector('[data-review-form]');
  const returnDialog = document.querySelector('[data-return-dialog]');
  const returnForm = document.querySelector('[data-return-form]');
  const returnSubmit = returnForm?.querySelector('[data-return-submit]');
  const returnFeedback = returnForm?.querySelector('[data-return-feedback]');
  const returnCancel = returnDialog?.querySelector('[data-return-cancel]');
  const reviewViewMode = reviewDialog?.querySelector('[data-review-view-mode]');
  const reviewViewStars = reviewDialog?.querySelector('[data-review-view-stars]');
  const reviewViewComment = reviewDialog?.querySelector('[data-review-view-comment]');
  const reviewToast = document.querySelector('[data-review-toast]');
  const reviewSubmit = reviewForm?.querySelector('[data-review-submit]');
  const reviewFeedback = reviewForm?.querySelector('[data-review-feedback]');
  const reviewStars = [...(reviewForm?.querySelectorAll('[data-review-star]') ?? [])];
  const reviewToneClasses = { muted: 'min-h-5 text-sm text-muted', error: 'min-h-5 text-sm text-sale', success: 'min-h-5 text-sm text-success' };
  let reviewTarget = null;
  let reviewRating = 0;
  let toastTimer = 0;

  const setReviewFeedback = (message, tone = 'muted') => {
    if (!reviewFeedback) return;
    reviewFeedback.textContent = message;
    reviewFeedback.className = reviewToneClasses[tone];
  };
  const paintStars = () => {
    for (const star of reviewStars) {
      const filled = Number(star.dataset.reviewStar) <= reviewRating;
      star.classList.toggle('text-ink', filled);
      star.classList.toggle('text-muted', !filled);
    }
  };
  const showReviewToast = (message) => {
    if (!reviewToast || disposed) return;
    reviewToast.textContent = message;
    reviewToast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { reviewToast.hidden = true; }, 2600);
  };

  function selectOrderFilter(filter) {
    if (!history) return;
    activeOrderFilter = filter;
    history.querySelectorAll('[data-order-filter]').forEach((tab) => {
      tab.setAttribute('aria-selected', String(tab.dataset.orderFilter === filter));
    });
    const list = history.querySelector('[data-order-list]');
    if (list) list.innerHTML = renderOrderList(purchaseOrders, filter);
  }

  function renderViewStars(count) {
    if (!reviewViewStars) return;
    reviewViewStars.innerHTML = [1, 2, 3, 4, 5].map((i) =>
      '<span class="' + (i <= count ? 'text-ink' : 'text-muted/30') + '">★</span>'
    ).join('');
  }

  function switchToViewMode() {
    if (!reviewDialog || !reviewTarget) return;
    const rating = Number(reviewTarget.dataset.rating) || 0;
    const comment = reviewTarget.dataset.comment || '';
    renderViewStars(rating);
    if (reviewViewComment) reviewViewComment.textContent = comment || '(Không có nhận xét)';
    reviewDialog.querySelectorAll('[data-review-product]').forEach((el) => {
      el.textContent = reviewTarget.dataset.productName || '';
    });
    reviewViewMode?.removeAttribute('hidden');
    reviewForm?.setAttribute('hidden', '');
  }

  function switchToEditMode() {
    if (!reviewDialog || !reviewTarget) return;
    const hasReview = reviewTarget.dataset.hasReview === 'true';
    reviewRating = Number(reviewTarget.dataset.rating) || 0;
    const titleEl = reviewDialog.querySelector('[data-review-title]');
    if (titleEl) titleEl.textContent = hasReview ? 'Chỉnh sửa đánh giá' : 'Viết đánh giá';
    reviewDialog.querySelectorAll('[data-review-product]').forEach((el) => {
      el.textContent = reviewTarget.dataset.productName || '';
    });
    if (reviewForm) reviewForm.elements.comment.value = reviewTarget.dataset.comment || '';
    setReviewFeedback('');
    paintStars();
    reviewForm?.removeAttribute('hidden');
    reviewViewMode?.setAttribute('hidden', '');
  }

  function openReview(button) {
    reviewTarget = button;
    const hasReview = button.dataset.hasReview === 'true';
    if (hasReview) {
      switchToViewMode();
    } else {
      switchToEditMode();
    }
    reviewDialog.showModal();
    return;
  }

  function handleHistoryClick(event) {
    const refresh = event.target.closest('[data-account-orders-refresh]');
    if (refresh) {
      void loadPurchaseHistory();
      return;
    }
    const tab = event.target.closest('[data-order-filter]');
    if (tab) {
      selectOrderFilter(tab.dataset.orderFilter || 'all');
      return;
    }
    const returnButton = event.target.closest('[data-order-return]');
    if (returnButton && returnDialog && returnForm) {
      returnForm.elements.invoice.value = returnButton.dataset.invoice || '';
      if (returnFeedback) { returnFeedback.textContent = ''; returnFeedback.className = 'min-h-5 text-sm text-muted'; }
      returnDialog.showModal();
      return;
    }
    const button = event.target.closest('[data-review-open]');
    if (button && reviewDialog) openReview(button);
  }

  async function handleReturnSubmit(event) {
    event.preventDefault();
    if (!returnForm || !returnFeedback || !returnSubmit) return;
    const invoice = String(returnForm.elements.invoice.value || '');
    const reason = String(returnForm.elements.reason.value || '');
    if (!reason) { returnForm.elements.reason.reportValidity(); return; }
    const token = getAuthToken();
    if (!token) { returnFeedback.textContent = 'Đăng nhập lại để gửi yêu cầu.'; returnFeedback.className = 'min-h-5 text-sm text-sale'; return; }
    returnSubmit.disabled = true;
    returnFeedback.textContent = 'Đang gửi yêu cầu…';
    returnFeedback.className = 'min-h-5 text-sm text-muted';
    try {
      const response = await fetch('/api/account/orders/' + encodeURIComponent(invoice) + '/return-request', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason, details: String(returnForm.elements.details.value || '').trim() }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Không gửi được yêu cầu trả hàng.');
      if (disposed) return;
      purchaseOrders = purchaseOrders.map((order) => order.invoice === invoice ? { ...order, returnRequest: payload.returnRequest } : order);
      activeOrderFilter = 'returns';
      history.innerHTML = renderPurchaseHistory(purchaseOrders);
      selectOrderFilter('returns');
      returnDialog.close();
      returnForm.reset();
      showReviewToast('Đã gửi yêu cầu trả hàng.');
    } catch (error) {
      if (!disposed) {
        returnFeedback.textContent = error.message || 'Không gửi được yêu cầu trả hàng.';
        returnFeedback.className = 'min-h-5 text-sm text-sale';
      }
    } finally {
      if (returnSubmit.isConnected) returnSubmit.disabled = false;
    }
  }
  function handleReviewDialogClick(event) {
    const star = event.target.closest('[data-review-star]');
    if (star) {
      reviewRating = Number(star.dataset.reviewStar);
      paintStars();
      return;
    }
    if (event.target.closest('[data-review-edit-btn]')) {
      switchToEditMode();
      return;
    }
    if (event.target.closest('[data-review-close]')) {
      reviewDialog.close();
      return;
    }
    if (event.target.closest('[data-review-cancel]')) {
      if (reviewTarget?.dataset.hasReview === 'true') {
        switchToViewMode();
      } else {
        reviewDialog.close();
      }
      return;
    }
  }
  async function handleReviewSubmit(event) {
    event.preventDefault();
    if (!reviewTarget) return;
    if (!reviewRating) { setReviewFeedback('Chọn số sao trước khi lưu.', 'error'); return; }
    const token = getAuthToken();
    if (!token) { setReviewFeedback('Đăng nhập lại để lưu đánh giá.', 'error'); return; }
    const comment = reviewForm.elements.comment.value.trim();
    reviewSubmit.disabled = true;
    setReviewFeedback('Đang lưu…');
    try {
      const response = await fetch('/api/account/reviews/' + encodeURIComponent(reviewTarget.dataset.productId), {
        method: 'PUT',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: reviewRating, comment }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Không lưu được đánh giá.');
      if (disposed) return;
      reviewTarget.dataset.rating = String(payload.review.rating);
      reviewTarget.dataset.comment = payload.review.comment;
      reviewTarget.dataset.hasReview = 'true';
      reviewTarget.textContent = 'Xem đánh giá';
      resetCatalog();
      reviewDialog.close();
      showReviewToast('Đã lưu đánh giá.');
    } catch (error) {
      if (!disposed) setReviewFeedback(error.message || 'Không lưu được đánh giá.', 'error');
    } finally {
      if (reviewSubmit.isConnected) reviewSubmit.disabled = false;
    }
  }

  history?.addEventListener('click', handleHistoryClick);
  const handleReturnCancel = () => returnDialog?.close();
  returnCancel?.addEventListener('click', handleReturnCancel);
  returnForm?.addEventListener('submit', handleReturnSubmit);
  reviewDialog?.addEventListener('click', handleReviewDialogClick);
  reviewForm?.addEventListener('submit', handleReviewSubmit);

  window.addEventListener('hashchange', showDelete);
  showDelete();
  return () => {
    disposed = true;
    cleanupAvatar();
    addressForm?.removeEventListener('submit', handleAddressSubmit);
    history?.removeEventListener('click', handleHistoryClick);
    returnCancel?.removeEventListener('click', handleReturnCancel);
    returnForm?.removeEventListener('submit', handleReturnSubmit);
    reviewDialog?.removeEventListener('click', handleReviewDialogClick);
    reviewForm?.removeEventListener('submit', handleReviewSubmit);
    window.clearTimeout(toastTimer);
    window.removeEventListener('hashchange', showDelete);
  };
}
