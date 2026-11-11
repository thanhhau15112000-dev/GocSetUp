import { getSession, getAuthToken, deleteAccount } from './auth-storage.js';
import { clearLegacyPurchaseHistory, readLegacyPurchaseHistory } from './orders.js';
import { renderPurchaseHistory } from '../components/account-page.js';
import { initializeAvatar } from './avatar.js';
import { resetCatalog } from '../data/catalog.js';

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
  const reviewDialog = document.querySelector('[data-review-dialog]');
  const reviewForm = document.querySelector('[data-review-form]');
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

  function openReview(button) {
    reviewTarget = button;
    reviewRating = Number(button.dataset.rating) || 0;
    reviewDialog.querySelector('[data-review-title]').textContent = reviewRating ? 'Chỉnh sửa đánh giá' : 'Viết đánh giá';
    reviewDialog.querySelector('[data-review-product]').textContent = button.dataset.productName || '';
    reviewForm.elements.comment.value = button.dataset.comment || '';
    setReviewFeedback('');
    paintStars();
    reviewDialog.showModal();
  }
  function handleHistoryClick(event) {
    const button = event.target.closest('[data-review-open]');
    if (button && reviewDialog) openReview(button);
  }
  function handleReviewDialogClick(event) {
    const star = event.target.closest('[data-review-star]');
    if (star) {
      reviewRating = Number(star.dataset.reviewStar);
      paintStars();
      return;
    }
    if (event.target.closest('[data-review-cancel]')) reviewDialog.close();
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
      reviewTarget.textContent = 'Chỉnh sửa đánh giá';
      resetCatalog();
      reviewDialog.close();
      showReviewToast('Đã lưu đánh giá.');
    } catch (error) {
      if (!disposed) setReviewFeedback(error.message || 'Không lưu được đánh giá.', 'error');
    } finally {
      if (reviewSubmit.isConnected) reviewSubmit.disabled = false;
    }
  }

  history.addEventListener('click', handleHistoryClick);
  reviewDialog?.addEventListener('click', handleReviewDialogClick);
  reviewForm?.addEventListener('submit', handleReviewSubmit);

  window.addEventListener('hashchange', showDelete);
  showDelete();
  return () => {
    disposed = true;
    cleanupAvatar();
    history.removeEventListener('click', handleHistoryClick);
    reviewDialog?.removeEventListener('click', handleReviewDialogClick);
    reviewForm?.removeEventListener('submit', handleReviewSubmit);
    window.clearTimeout(toastTimer);
    window.removeEventListener('hashchange', showDelete);
  };
}
