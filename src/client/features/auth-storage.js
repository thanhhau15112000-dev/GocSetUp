const sessionKey = 'goc-setup:session:v1';
const tokenKey = 'goc-setup:auth-token';
const adminTokenKey = 'goc-setup:admin-token';

function storeSession(account, token) {
  localStorage.setItem(sessionKey, JSON.stringify(account));
  if (token) localStorage.setItem(tokenKey, token);
}
export function getSession() {
  try {
    const session = JSON.parse(localStorage.getItem(sessionKey) || 'null');
    if (typeof session?.name !== 'string' || typeof session?.email !== 'string') return null;
    return { name: session.name, email: session.email, role: session.role === 'admin' ? 'admin' : 'user' };
  } catch { return null; }
}
export function getAuthToken() { try { return localStorage.getItem(tokenKey) || ''; } catch { return ''; } }
export function getAdminAuthorization() {
  const session = getSession();
  if (session?.role === 'admin') {
    const authToken = getAuthToken();
    if (authToken) return 'Bearer ' + authToken;
    const adminToken = getAdminToken();
    return adminToken ? 'Basic ' + adminToken : '';
  }
  if (session) return '';
  const adminToken = getAdminToken();
  return adminToken ? 'Basic ' + adminToken : '';
}
export function hasAdminSession() { return Boolean(getAdminAuthorization()); }
export async function authRequest(path, data = {}, authorized = false) {
  try {
    const token = localStorage.getItem(tokenKey);
    const response = await fetch('/api/auth/' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(authorized && token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(data),
    });
    const payload = await response.json();
    if (!response.ok) return { ok: false, message: payload.error || 'Không thể hoàn tất thao tác.' };
    if (payload.token && payload.account) {
      clearAdminToken();
      storeSession(payload.account, payload.token);
    }
    return { ok: true, ...payload };
  } catch { return { ok: false, message: 'Không kết nối được máy chủ.' }; }
}
export async function loginAccount({ email, password }) { return authRequest('login', { email, password }); }
export function getAdminToken() { try { return sessionStorage.getItem(adminTokenKey) || ''; } catch { return ''; } }
export function clearAdminToken() { try { sessionStorage.removeItem(adminTokenKey); } catch {} }
export async function loginAdmin({ email, password }) {
  const loginId = email.trim().toLowerCase();
  const token = btoa(Array.from(new TextEncoder().encode(loginId + ':' + password), (byte) => String.fromCharCode(byte)).join(''));
  let response;
  try { response = await fetch('/api/admin/collections', { headers: { Accept: 'application/json', Authorization: 'Basic ' + token } }); }
  catch { return { ok: false, message: 'Không kết nối được máy chủ.' }; }
  if (!response.ok) { const payload = await response.json().catch(() => ({})); return { ok: false, message: payload.error || 'Email hoặc mật khẩu quản trị không đúng.' }; }
  const account = { name: 'Quản trị viên', email: loginId, role: 'admin' };
  try { localStorage.removeItem(tokenKey); sessionStorage.setItem(adminTokenKey, token); storeSession(account); }
  catch { clearAdminToken(); return { ok: false, message: 'Không thể lưu phiên đăng nhập trên trình duyệt này.' }; }
  return { ok: true, account };
}
export function logoutAccount() {
  if (localStorage.getItem(tokenKey)) void authRequest('logout', {}, true);
  clearAdminToken();
  try { localStorage.removeItem(sessionKey); localStorage.removeItem(tokenKey); } catch {}
}
export async function deleteAccount(password) {
  const result = await authRequest('delete', { password }, true);
  if (result.ok) logoutAccount();
  return result;
}
