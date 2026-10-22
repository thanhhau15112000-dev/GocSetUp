import { renderAdminCollection, renderAdminTabs } from '../components/admin-page.js';
import { resetCatalog } from '../data/catalog.js';
import { clearAdminToken, getAdminToken, loginAdmin } from './auth-storage.js';

export function initializeAdminPage() {
  const loginForm = document.querySelector('[data-admin-login]');
  const workspace = document.querySelector('[data-admin-workspace]');
  const tabs = document.querySelector('[data-admin-tabs]');
  const panel = document.querySelector('[data-admin-collection]');
  const feedback = document.querySelector('[data-admin-feedback]');
  const logoutLink = document.querySelector('[data-admin-logout]');
  if (!loginForm || !workspace || !tabs || !panel || !feedback || !logoutLink) return;

  let token = getAdminToken();
  let collections = [];
  let active = null;
  let disposed = false;

  async function request(path, { method = 'GET', body } = {}) {
    const response = await fetch('/api/admin' + path, {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: 'Basic ' + token,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401) signOut('Phiên quản trị không còn hợp lệ. Đăng nhập lại.');
    if (!response.ok) throw new Error(payload.error || 'Yêu cầu thất bại.');
    return payload;
  }

  function showSignedIn(signedIn) {
    loginForm.classList.toggle('hidden', signedIn);
    workspace.classList.toggle('hidden', !signedIn);
    logoutLink.classList.toggle('hidden', !signedIn);
  }

  function signOut(message = '') {
    token = '';
    clearAdminToken();
    collections = [];
    active = null;
    panel.innerHTML = '';
    tabs.innerHTML = '';
    showSignedIn(false);
    feedback.textContent = message;
  }

  async function openCollection(name) {
    active = collections.find((collection) => collection.name === name) || collections[0];
    tabs.innerHTML = renderAdminTabs(collections, active.name);
    panel.innerHTML = '<p class="text-xs text-muted">Đang tải…</p>';
    const loading = active;
    const data = await request('/' + encodeURIComponent(loading.name));
    if (disposed || active !== loading) return;
    panel.innerHTML = renderAdminCollection(loading, data);
  }

  async function start() {
    feedback.textContent = 'Đang kiểm tra…';
    try {
      collections = (await request('/collections')).collections;
      if (disposed) return;
      showSignedIn(true);
      feedback.textContent = '';
      await openCollection(active?.name || collections[0].name);
    } catch (error) {
      if (!disposed && token) feedback.textContent = error.message;
    }
  }

  function parseEditor(form) {
    try {
      return JSON.parse(form.querySelector('[data-admin-json]').value);
    } catch {
      throw new Error('JSON không hợp lệ. Kiểm tra dấu phẩy, ngoặc và dấu nháy.');
    }
  }

  async function runAction(control, action, successMessage) {
    control.disabled = true;
    feedback.textContent = 'Đang lưu…';
    try {
      await action();
      resetCatalog();
      if (disposed) return;
      await openCollection(active.name);
      feedback.textContent = successMessage;
    } catch (error) {
      if (!disposed) feedback.textContent = error.message;
    } finally {
      if (control.isConnected) control.disabled = false;
    }
  }

  async function handleLogin(event) {
    event.preventDefault();
    const formData = new FormData(loginForm);
    const submitButton = loginForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    feedback.textContent = 'Đang kiểm tra…';
    const result = await loginAdmin({
      email: String(formData.get('email') || ''),
      password: String(formData.get('password') || ''),
    });
    if (disposed) return;
    submitButton.disabled = false;
    if (!result.ok) {
      feedback.textContent = result.message;
      return;
    }
    loginForm.reset();
    token = getAdminToken();
    start();
  }

  function handleTabClick(event) {
    const tab = event.target.closest('[data-admin-tab]');
    if (!tab) return;
    feedback.textContent = '';
    openCollection(tab.dataset.adminTab).catch((error) => {
      if (!disposed) feedback.textContent = error.message;
    });
  }

  function handleSubmit(event) {
    const form = event.target.closest('[data-admin-form]');
    if (!form || !active) return;
    event.preventDefault();
    const submitButton = form.querySelector('button[type="submit"]');
    const base = '/' + encodeURIComponent(active.name);

    runAction(submitButton, async () => {
      const record = parseEditor(form);
      if (form.dataset.adminForm === 'create') await request(base, { method: 'POST', body: record });
      else if (form.dataset.adminForm === 'update') await request(base + '/' + encodeURIComponent(form.dataset.adminId), { method: 'PUT', body: record });
      else await request(base, { method: 'PUT', body: record });
    }, 'Đã lưu.');
  }

  function handleDelete(event) {
    const deleteButton = event.target.closest('[data-admin-delete]');
    if (!deleteButton || !active) return;
    const id = deleteButton.closest('[data-admin-form]').dataset.adminId;
    if (!window.confirm('Xóa bản ghi ' + id + ' khỏi ' + active.name + '? Thao tác này không hoàn tác được.')) return;
    runAction(deleteButton, () => request('/' + encodeURIComponent(active.name) + '/' + encodeURIComponent(id), { method: 'DELETE' }), 'Đã xóa ' + id + '.');
  }

  loginForm.addEventListener('submit', handleLogin);
  tabs.addEventListener('click', handleTabClick);
  panel.addEventListener('submit', handleSubmit);
  panel.addEventListener('click', handleDelete);
  if (token) start();

  return () => {
    disposed = true;
    loginForm.removeEventListener('submit', handleLogin);
    tabs.removeEventListener('click', handleTabClick);
    panel.removeEventListener('submit', handleSubmit);
    panel.removeEventListener('click', handleDelete);
  };
}
