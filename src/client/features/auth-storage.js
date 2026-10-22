const accountsKey = 'goc-setup:accounts:v1';
const sessionKey = 'goc-setup:session:v1';
// Admin credentials live for this tab only; the server checks them on every admin request.
const adminTokenKey = 'goc-setup:admin-token';
const passwordIterations = 120000;

function readAccounts() {
  try {
    const parsed = JSON.parse(localStorage.getItem(accountsKey) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function encodeBase64(bytes) {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
}

function decodeBase64(value) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

async function derivePasswordHash(password, salt, iterations) {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.subtle) throw new Error('CRYPTO_UNAVAILABLE');

  const material = await cryptoApi.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await cryptoApi.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    256,
  );

  return encodeBase64(new Uint8Array(bits));
}

function constantTimeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string' || left.length !== right.length) return false;

  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

function storeSession(account) {
  localStorage.setItem(sessionKey, JSON.stringify({ name: account.name, email: account.email }));
}

export function getSession() {
  try {
    const session = JSON.parse(localStorage.getItem(sessionKey) || 'null');
    if (typeof session?.name !== 'string' || typeof session?.email !== 'string') return null;
    return { name: session.name, email: session.email };
  } catch {
    return null;
  }
}

export async function registerAccount({ name, email, password }) {
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();
  const accounts = readAccounts();

  if (!cleanName || !cleanEmail || password.length < 8) {
    return { ok: false, message: 'Hãy nhập tên, email và mật khẩu có ít nhất 8 ký tự.' };
  }

  if (accounts.some((account) => account?.email === cleanEmail)) {
    return { ok: false, message: 'Email này đã được đăng ký.' };
  }

  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.getRandomValues || !cryptoApi?.subtle) {
    return { ok: false, message: 'Trình duyệt không hỗ trợ lưu tài khoản trên thiết bị này.' };
  }

  const saltBytes = cryptoApi.getRandomValues(new Uint8Array(16));
  const salt = encodeBase64(saltBytes);
  const passwordHash = await derivePasswordHash(password, saltBytes, passwordIterations);
  const account = {
    name: cleanName,
    email: cleanEmail,
    salt,
    passwordHash,
    iterations: passwordIterations,
  };

  try {
    const previousAccounts = localStorage.getItem(accountsKey);
    const previousSession = localStorage.getItem(sessionKey);
    try {
      localStorage.setItem(accountsKey, JSON.stringify([...accounts, account]));
      storeSession(account);
    } catch (error) {
      if (previousAccounts === null) localStorage.removeItem(accountsKey);
      else localStorage.setItem(accountsKey, previousAccounts);
      if (previousSession === null) localStorage.removeItem(sessionKey);
      else localStorage.setItem(sessionKey, previousSession);
      throw error;
    }
    return { ok: true, account: { name: cleanName, email: cleanEmail } };
  } catch {
    return { ok: false, message: 'Không thể lưu tài khoản vào trình duyệt.' };
  }
}

export async function loginAccount({ email, password }) {
  const cleanEmail = email.trim().toLowerCase();
  const account = readAccounts().find((item) => item?.email === cleanEmail);

  if (!account || typeof account.salt !== 'string' || typeof account.passwordHash !== 'string') {
    return { ok: false, message: 'Email hoặc mật khẩu chưa chính xác.' };
  }

  try {
    const iterations = Number.isSafeInteger(account.iterations) && account.iterations >= 10000 && account.iterations <= 300000
      ? account.iterations
      : passwordIterations;
    const hash = await derivePasswordHash(password, decodeBase64(account.salt), iterations);
    if (!constantTimeEqual(hash, account.passwordHash)) {
      return { ok: false, message: 'Email hoặc mật khẩu chưa chính xác.' };
    }
    storeSession(account);
    return { ok: true, account: { name: account.name, email: account.email } };
  } catch {
    return { ok: false, message: 'Không thể xác thực trên trình duyệt này.' };
  }
}

export function getAdminToken() {
  try {
    return sessionStorage.getItem(adminTokenKey) || '';
  } catch {
    return '';
  }
}

export function clearAdminToken() {
  try {
    sessionStorage.removeItem(adminTokenKey);
  } catch {
    // Nothing is stored when sessionStorage is unavailable.
  }
}

export async function loginAdmin({ email, password }) {
  const cleanEmail = email.trim().toLowerCase();
  const token = encodeBase64(new TextEncoder().encode(cleanEmail + ':' + password));
  let response;
  try {
    response = await fetch('/api/admin/collections', {
      headers: { Accept: 'application/json', Authorization: 'Basic ' + token },
    });
  } catch {
    return { ok: false, message: 'Không kết nối được máy chủ.' };
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    return { ok: false, message: payload.error || 'Email hoặc mật khẩu quản trị không đúng.' };
  }

  const account = { name: 'Quản trị viên', email: cleanEmail };
  try {
    sessionStorage.setItem(adminTokenKey, token);
    storeSession(account);
  } catch {
    clearAdminToken();
    return { ok: false, message: 'Không thể lưu phiên đăng nhập trên trình duyệt này.' };
  }
  return { ok: true, account };
}

export function logoutAccount() {
  clearAdminToken();
  try {
    localStorage.removeItem(sessionKey);
  } catch {
    // The page can still render as signed out when browser storage is unavailable.
  }
}
