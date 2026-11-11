import { getAuthToken } from './auth-storage.js';
import { setNavAvatar } from './nav-avatar.js';

const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
const maxBytes = 5 * 1024 * 1024;

// Hiển thị ảnh đại diện; nếu trang có nút điều khiển thì bật thêm đổi/gỡ ảnh.
export function initializeAvatar() {
  const image = document.querySelector('[data-avatar-image]');
  if (!image) return () => {};
  const fallback = document.querySelector('[data-avatar-fallback]');
  const openButton = document.querySelector('[data-avatar-open]');
  const removeButton = document.querySelector('[data-avatar-remove]');
  const input = document.querySelector('[data-avatar-input]');
  const feedback = document.querySelector('[data-avatar-feedback]');
  const toast = document.querySelector('[data-avatar-toast]');
  const controller = new AbortController();
  let objectUrl = '';
  let version = 0;
  let disposed = false;
  let toastTimer = 0;

  const toneClasses = { muted: 'text-muted', error: 'text-sale', success: 'text-success' };
  const say = (message, tone = 'muted') => {
    if (!feedback || disposed) return;
    feedback.textContent = message;
    feedback.className = 'text-sm ' + toneClasses[tone];
  };
  const showToast = (message) => {
    if (!toast || disposed) return;
    toast.textContent = message;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toast.hidden = true; }, 2600);
  };
  const setBusy = (busy) => {
    if (openButton) openButton.disabled = busy;
    if (removeButton) removeButton.disabled = busy;
  };

  function show(blob) {
    if (disposed) return;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(blob);
    image.src = objectUrl;
    image.classList.remove('hidden');
    if (fallback) fallback.hidden = true;
    if (removeButton) removeButton.hidden = false;
  }

  function hide() {
    if (disposed) return;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = '';
    image.removeAttribute('src');
    image.classList.add('hidden');
    if (fallback) fallback.hidden = false;
    if (removeButton) removeButton.hidden = true;
  }

  async function load() {
    const token = getAuthToken();
    if (!token) return;
    const requestVersion = version;
    try {
      const response = await fetch('/api/auth/avatar', { headers: { Authorization: 'Bearer ' + token }, signal: controller.signal });
      if (response.status === 204) return;
      if (response.status === 401) { say('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.', 'error'); return; }
      if (!response.ok) { if (response.status !== 404) say('Không tải được ảnh đại diện.', 'error'); return; }
      const blob = await response.blob();
      if (requestVersion === version) show(blob);
    } catch (error) {
      if (error.name !== 'AbortError') say('Không tải được ảnh đại diện.', 'error');
    }
  }

  async function send(options, failure) {
    const response = await fetch('/api/auth/avatar', { ...options, signal: controller.signal });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || failure);
  }

  openButton?.addEventListener('click', () => input?.click());

  input?.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!allowedTypes.includes(file.type)) return say('Chỉ nhận ảnh JPG, PNG hoặc WebP.', 'error');
    if (file.size > maxBytes) return say('Ảnh cần nhỏ hơn 5 MB.', 'error');
    version += 1;
    setBusy(true);
    say('Đang tải ảnh lên…');
    try {
      await send({ method: 'POST', headers: { Authorization: 'Bearer ' + getAuthToken(), 'Content-Type': file.type }, body: file }, 'Không thể lưu ảnh đại diện.');
      show(file);
      setNavAvatar(file);
      say('Đã cập nhật ảnh đại diện.', 'success');
      showToast('Tải ảnh lên thành công.');
    } catch (error) {
      if (error.name !== 'AbortError') { say(error.message || 'Không thể lưu ảnh đại diện.', 'error'); void load(); }
    } finally {
      if (!disposed) setBusy(false);
    }
  });

  removeButton?.addEventListener('click', async () => {
    version += 1;
    setBusy(true);
    say('Đang gỡ ảnh…');
    try {
      await send({ method: 'DELETE', headers: { Authorization: 'Bearer ' + getAuthToken() } }, 'Không thể gỡ ảnh đại diện.');
      hide();
      setNavAvatar(null);
      say('Đã gỡ ảnh đại diện.', 'success');
    } catch (error) {
      if (error.name !== 'AbortError') say(error.message || 'Không thể gỡ ảnh đại diện.', 'error');
    } finally {
      if (!disposed) setBusy(false);
    }
  });

  void load();
  return () => {
    disposed = true;
    window.clearTimeout(toastTimer);
    controller.abort();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  };
}
