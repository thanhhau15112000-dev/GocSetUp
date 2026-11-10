import { randomBytes, randomInt, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { createAccount, getSupabase, getAccount, saveAccount, removeAccount } from './supabase.js';

const avatarMaxBytes = 5 * 1024 * 1024;
const codeLifetimeMs = 60_000;
const challenges = new Map();
const sessions = new Map();
const lastSent = new Map();
const loginFailures = new Map();
let queue = Promise.resolve();
const fail = (status, message) => Object.assign(new Error(message), { status });
const normalize = (value) => typeof value === 'string' ? value.trim().toLowerCase() : '';
const hashCode = (code) => createHash('sha256').update(code).digest();

async function removeAvatar(path) {
  if (typeof path !== 'string' || !/^[a-f0-9]{64}\/(?:[a-f0-9]{48}|legacy-[a-f0-9]{64})\.(?:jpg|png|webp)$/.test(path)) return;
  const { error } = await getSupabase().storage.from('avatars').remove([path]);
  if (error) throw error;
}
function avatarType(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  return null;
}
async function readAvatarBody(request) {
  const declaredLength = Number(request.headers['content-length']);
  if (Number.isFinite(declaredLength) && declaredLength > avatarMaxBytes) throw fail(413, 'Ảnh cần nhỏ hơn 5 MB.');
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.byteLength;
    if (size > avatarMaxBytes) throw fail(413, 'Ảnh cần nhỏ hơn 5 MB.');
    chunks.push(chunk);
  }
  if (!size) throw fail(400, 'Hãy chọn một ảnh để tải lên.');
  return Buffer.concat(chunks, size);
}
function derive(password, salt) { return scryptSync(password, salt, 64).toString('hex'); }
function makeSession(account) {
  const token = randomBytes(32).toString('hex');
  const role = account.role === 'admin' ? 'admin' : 'user';
  sessions.set(token, { email: account.email, role, expires: Date.now() + 86400000 });
  return { token, account: { name: account.name, email: account.email, role } };
}
function activeSessionForRequest(request) {
  const token = /^Bearer ([a-f0-9]{64})$/.exec(request.headers.authorization || '')?.[1];
  const session = token ? sessions.get(token) : null;
  if (!session || session.expires <= Date.now()) {
    if (token) sessions.delete(token);
    return null;
  }
  return session;
}
export function hasActiveUserSession(request) { return Boolean(activeSessionForRequest(request)); }
export function hasActiveAdminSession(request) { return activeSessionForRequest(request)?.role === 'admin'; }
export function getActiveUserSession(request) { return activeSessionForRequest(request); }
function revoke(email) {
  for (const [token, session] of sessions) if (session.email === email) sessions.delete(token);
}
function validateEmail(email) {
  const demoEmail = normalize(process.env.RESEND_DEMO_EMAIL);
  if (!demoEmail) throw fail(503, 'Server chưa cấu hình RESEND_DEMO_EMAIL trong .env.');
  if (!email || email !== demoEmail) throw fail(400, 'Email demo được cấu hình là ' + demoEmail + '. Hãy nhập đúng địa chỉ này để nhận mã.');
}
function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) throw fail(400, 'Mật khẩu cần từ 8 đến 128 ký tự.');
}
async function sendCode(email, purpose, data = {}) {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) throw fail(503, 'Chưa cấu hình dịch vụ email.');
  const id = purpose + ':' + email;
  if (Date.now() - (lastSent.get(id) || 0) < 60000) throw fail(429, 'Hãy đợi 60 giây trước khi yêu cầu mã mới.');
  const code = String(randomInt(0, 1000000)).padStart(6, '0');
  let result;
  try {
    result = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'Góc Setup <onboarding@resend.dev>', to: [email], subject: purpose === 'register' ? 'Mã xác nhận đăng ký Góc Setup' : 'Mã đặt lại mật khẩu Góc Setup', text: `Mã xác nhận của bạn: ${code}\nMã có hiệu lực trong 1 phút.${purpose === 'register' ? '\nNếu bạn không yêu cầu, hãy bỏ qua email này.' : ''}` }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw fail(504, 'Gọi Resend quá 15 giây chưa phản hồi. Kiểm tra kết nối mạng rồi thử lại.');
    }
    if (error instanceof TypeError) {
      throw fail(503, 'Không kết nối được api.resend.com. Kiểm tra Internet hoặc DNS rồi thử lại.');
    }
    const detail = typeof error?.message === 'string' ? error.message.replace(/[\r\n\t]+/g, ' ').slice(0, 200) : '';
    throw fail(502, 'Lỗi khi gọi dịch vụ Resend.' + (detail ? ' Chi tiết: ' + detail : ''));
  }
  if (!result.ok) {
    const details = await result.json().catch(() => ({}));
    const providerMessage = typeof details.message === 'string' ? details.message
      : typeof details.error === 'string' ? details.error : '';
    const safeMessage = providerMessage.replaceAll(key, '[đã ẩn API key]').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 400);
    if (result.status === 401) {
      throw fail(502, 'Resend từ chối API key (401). Kiểm tra RESEND_API_KEY trong .env.' + (safeMessage ? ' Chi tiết: ' + safeMessage : ''));
    }
    if (result.status === 403) {
      throw fail(502, 'Resend từ chối gửi email (403). Kiểm tra quyền API key, email người nhận và giới hạn địa chỉ gửi thử.' + (safeMessage ? ' Chi tiết từ Resend: ' + safeMessage : ''));
    }
    if (result.status === 429) {
      throw fail(429, 'Resend đang giới hạn số email gửi. Đợi một lúc rồi thử lại.' + (safeMessage ? ' Chi tiết: ' + safeMessage : ''));
    }
    throw fail(502, 'Resend trả lỗi HTTP ' + result.status + '.' + (safeMessage ? ' Chi tiết: ' + safeMessage : ' Không có nội dung lỗi từ Resend.'));
  }
  lastSent.set(id, Date.now());
  challenges.set(id, { hash: hashCode(code), expires: Date.now() + codeLifetimeMs, attempts: 0, ...data });
}
function consumeCode(email, purpose, code) {
  const id = purpose + ':' + email;
  const challenge = challenges.get(id);
  if (!challenge || challenge.expires <= Date.now()) { challenges.delete(id); throw fail(400, 'Mã đã hết hạn sau 1 phút hoặc chưa được gửi. Hãy yêu cầu mã mới.'); }
  if (typeof code !== 'string' || !/^\d{6}$/.test(code) || !timingSafeEqual(hashCode(code), challenge.hash)) {
    challenge.attempts += 1;
    if (challenge.attempts >= 5) challenges.delete(id);
    throw fail(400, 'Mã không đúng hoặc đã hết hạn.');
  }
  return { id, challenge };
}
async function body(request) {
  let size = 0; const chunks = [];
  for await (const chunk of request) { size += chunk.length; if (size > 8192) throw fail(413, 'Yêu cầu quá lớn.'); chunks.push(chunk); }
  try { const value = JSON.parse(Buffer.concat(chunks).toString()); if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error(); return value; }
  catch { throw fail(400, 'Dữ liệu không hợp lệ.'); }
}
function respond(res, status, payload) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(payload)); }
async function action(path, request, data) {
  const email = normalize(data.email);
  if (path === '/api/auth/register/send') {
    validateEmail(email); validatePassword(data.password);
    const name = typeof data.name === 'string' ? data.name.trim() : '';
    if (!name || name.length > 80) throw fail(400, 'Hãy nhập họ tên hợp lệ.');
    if (await getAccount(email)) throw fail(409, 'Email này đã được đăng ký.');
    const salt = randomBytes(16).toString('hex');
    await sendCode(email, 'register', { account: { name, email, salt, passwordHash: derive(data.password, salt), role: 'user' } });
    return { message: 'Đã gửi mã xác nhận. Hãy kiểm tra email.' };
  }
  if (path === '/api/auth/register/verify') {
    validateEmail(email); const { id, challenge } = consumeCode(email, 'register', data.code);
    if (await getAccount(email)) throw fail(409, 'Email này đã được đăng ký.');
    try { await createAccount(challenge.account); }
    catch (error) { if (error?.code === '23505') throw fail(409, 'Email này đã được đăng ký.'); throw error; }
    challenges.delete(id);
    return makeSession(challenge.account);
  }
  if (path === '/api/auth/reset/send') {
    validateEmail(email);
    if (!await getAccount(email)) throw fail(400, 'Email chưa được đăng ký.');
    await sendCode(email, 'reset'); return { message: 'Đã gửi mã đặt lại mật khẩu. Hãy kiểm tra email.' };
  }
  if (path === '/api/auth/reset/verify') {
    validateEmail(email); validatePassword(data.password); const { id } = consumeCode(email, 'reset', data.code);
    const account = await getAccount(email);
    if (!account) throw fail(400, 'Email chưa được đăng ký.');
    account.salt = randomBytes(16).toString('hex'); account.passwordHash = derive(data.password, account.salt);
    await saveAccount(account); challenges.delete(id); revoke(email); return { message: 'Đã đổi mật khẩu. Hãy đăng nhập lại.' };
  }
  if (path === '/api/auth/login') {
    validateEmail(email); validatePassword(data.password);
    const failures = loginFailures.get(email) || { count: 0, until: 0 };
    if (failures.until > Date.now()) throw fail(429, 'Đã thử quá nhiều lần. Hãy đợi 15 phút.');
    const account = await getAccount(email);
    if (!account || !timingSafeEqual(Buffer.from(derive(data.password, account.salt), 'hex'), Buffer.from(account.passwordHash, 'hex'))) {
      failures.count += 1;
      if (failures.count >= 5) { failures.count = 0; failures.until = Date.now() + 900000; }
      loginFailures.set(email, failures);
      throw fail(401, 'Email hoặc mật khẩu chưa chính xác.');
    }
    loginFailures.delete(email); return makeSession(account);
  }
  if (path === '/api/auth/logout' || path === '/api/auth/delete') {
    const token = /^Bearer ([a-f0-9]{64})$/.exec(request.headers.authorization || '')?.[1];
    const session = sessions.get(token);
    if (!session || session.expires <= Date.now()) { sessions.delete(token); throw fail(401, 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.'); }
    if (path.endsWith('/delete')) {
      validatePassword(data.password); const account = await getAccount(session.email);
      if (!account || !timingSafeEqual(Buffer.from(derive(data.password, account.salt), 'hex'), Buffer.from(account.passwordHash, 'hex'))) throw fail(401, 'Mật khẩu chưa chính xác.');
      await removeAccount(session.email); revoke(session.email);
      challenges.delete('register:' + session.email); challenges.delete('reset:' + session.email);
      await removeAvatar(account.avatarId).catch(() => {});
    } else sessions.delete(token);
    return { ok: true };
  }
  throw fail(404, 'Không tìm thấy yêu cầu.');
}
async function handleAvatarRequest(request, response) {
  const session = activeSessionForRequest(request);
  if (!session) {
    request.resume();
    respond(response, 401, { error: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.' });
    return true;
  }

  if (request.method === 'GET') {
    try {
      const account = await getAccount(session.email);
      if (!account?.avatarId) { response.writeHead(204, { 'Cache-Control': 'no-store' }); response.end(); return true; }
      const { data, error } = await getSupabase().storage.from('avatars').download(account.avatarId);
      if (error || !data) throw error || new Error('Avatar object was not returned.');
      const image = Buffer.from(await data.arrayBuffer());
      const mime = account.avatarId.endsWith('.png') ? 'image/png' : account.avatarId.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
      response.writeHead(200, {
        'Cache-Control': 'private, no-store',
        'Content-Length': image.byteLength,
        'Content-Type': mime,
        'Content-Disposition': 'inline',
        'X-Content-Type-Options': 'nosniff',
      });
      response.end(image);
    } catch {
      respond(response, 500, { error: 'Không tải được ảnh đại diện.' });
    }
    return true;
  }

  if (request.method === 'DELETE') {
    request.resume();
    const run = queue.then(async () => {
      const account = await getAccount(session.email);
      if (!account) throw fail(401, 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.');
      const previousAvatarId = account.avatarId;
      if (!previousAvatarId) return { ok: true };
      delete account.avatarId;
      await saveAccount(account);
      await removeAvatar(previousAvatarId).catch(() => {});
      return { ok: true };
    });
    queue = run.catch(() => {});
    try { respond(response, 200, await run); }
    catch (error) { respond(response, error.status || 500, { error: error.status ? error.message : 'Không thể gỡ ảnh đại diện. Hãy thử lại.' }); }
    return true;
  }

  if (request.method !== 'POST') {
    request.resume();
    response.writeHead(405, { Allow: 'GET, POST, DELETE', 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ error: 'Phương thức không hợp lệ.' }));
    return true;
  }

  const contentType = String(request.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase();
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) {
    request.resume();
    respond(response, 400, { error: 'Chỉ nhận ảnh JPG, PNG hoặc WebP.' });
    return true;
  }

  let image;
  try {
    image = await readAvatarBody(request);
  } catch (error) {
    respond(response, error.status || 400, { error: error.status ? error.message : 'Dữ liệu ảnh không hợp lệ.' });
    return true;
  }
  const type = avatarType(image);
  if (!type || type.mime !== contentType) {
    respond(response, 400, { error: 'Không đọc được ảnh này. Chọn ảnh JPG, PNG hoặc WebP.' });
    return true;
  }

  const run = queue.then(async () => {
    const account = await getAccount(session.email);
    if (!account) throw fail(401, 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.');
    const avatarId = createHash('sha256').update(session.email).digest('hex') + '/' + randomBytes(24).toString('hex') + '.' + type.ext;
    const { error: uploadError } = await getSupabase().storage.from('avatars').upload(avatarId, image, {
      contentType: type.mime,
      cacheControl: '3600',
      upsert: false,
    });
    if (uploadError) throw uploadError;
    const previousAvatarId = account.avatarId;
    account.avatarId = avatarId;
    try {
      await saveAccount(account);
    } catch (error) {
      await removeAvatar(avatarId).catch(() => {});
      throw error;
    }
    await removeAvatar(previousAvatarId).catch(() => {});
    return { ok: true };
  });
  queue = run.catch(() => {});
  try { respond(response, 200, await run); }
  catch (error) { respond(response, error.status || 500, { error: error.status ? error.message : 'Không thể lưu ảnh đại diện. Hãy thử lại.' }); }
  return true;
}
export async function handleAuthRequest(path, request, response) {
  if (path === '/api/auth/avatar') return handleAvatarRequest(request, response);
  if (path === '/api/auth/session') {
    if (request.method !== 'GET') { respond(response, 405, { error: 'Phương thức không hợp lệ.' }); return true; }
    if (!hasActiveUserSession(request)) { respond(response, 401, { error: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.' }); return true; }
    respond(response, 200, { ok: true });
    return true;
  }
  if (!path.startsWith('/api/auth/')) return false;
  if (request.method !== 'POST') { respond(response, 405, { error: 'Phương thức không hợp lệ.' }); return true; }
  try {
    const data = await body(request);
    const run = queue.then(() => action(path, request, data)); queue = run.catch(() => {});
    respond(response, 200, await run);
  } catch (error) { respond(response, error.status || 500, { error: error.status ? error.message : 'Không thể xử lý yêu cầu. Hãy thử lại.' }); }
  return true;
}
