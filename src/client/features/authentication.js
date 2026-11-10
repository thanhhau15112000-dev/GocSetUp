import { authRequest, loginAccount, loginAdmin } from './auth-storage.js';
import { readReturnTarget } from './return-target.js';

export function initializeAuthForm() {
  const form = document.querySelector('#auth-form');
  const feedback = document.querySelector('#auth-feedback');
  const submit = form?.querySelector('button[type="submit"]');
  const resendButton = form?.querySelector('[data-auth-resend]');
  if (!form || !feedback || !submit) return;
  let codeSent = false;
  let busy = false;
  let sentEmail = '';
  let resendUntil = 0;
  let resendTimer = null;
  const updateResendButton = () => {
    if (!resendButton) return;
    const seconds = Math.ceil((resendUntil - Date.now()) / 1000);
    if (seconds > 0) {
      resendButton.disabled = true;
      resendButton.textContent = 'Gửi lại mã sau ' + seconds + ' giây';
    } else {
      resendButton.disabled = busy;
      resendButton.textContent = 'Gửi mã mới';
      if (resendTimer) { clearInterval(resendTimer); resendTimer = null; }
    }
  };
  const startResendCooldown = () => {
    resendUntil = Date.now() + 60000;
    updateResendButton();
    if (resendTimer) clearInterval(resendTimer);
    resendTimer = setInterval(updateResendButton, 250);
  };
  const mode = form.dataset.mode;
  const initialLabel = submit.textContent;
  const showFeedback = (message, success = false) => {
    feedback.textContent = message;
    feedback.style.display = message ? 'block' : 'none';
    feedback.style.color = success ? '#d1fae5' : '#fecaca';
    feedback.style.backgroundColor = success ? 'rgba(6, 78, 59, .55)' : 'rgba(127, 29, 29, .38)';
    feedback.style.borderColor = success ? 'rgba(52, 211, 153, .4)' : 'rgba(248, 113, 113, .4)';
  };
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    showFeedback('');
    const fields = new FormData(form);
    const email = String(fields.get('email') || '').trim().toLowerCase();
    const password = String(fields.get('password') || '');
    if ((mode === 'register' || mode === 'reset') && password !== String(fields.get('confirmPassword') || '')) {
      showFeedback('Mật khẩu nhập lại chưa khớp.'); return;
    }
    if (codeSent && email !== sentEmail) { showFeedback('Email đã thay đổi. Hãy tải lại trang để gửi mã mới.'); return; }
    busy = true;
    submit.disabled = true; submit.textContent = 'Đang xử lý…';
    updateResendButton();
    try {
      let result;
      if (mode === 'login') {
        result = await loginAccount({ email, password });
        if (!result.ok) { const admin = await loginAdmin({ email, password }); if (admin.ok) { window.location.hash = '#/admin'; return; } }
      } else if (!codeSent) {
        result = await authRequest(mode + '/send', { email, password, name: String(fields.get('name') || '') });
        if (result.ok) {
          codeSent = true; sentEmail = email;
          const input = form.querySelector('[name="code"]'); input.closest('label').hidden = false; input.closest('label').classList.remove('hidden'); input.closest('label').classList.add('grid'); input.required = true;
          form.querySelector('[name="email"]').readOnly = true;
          if (mode === 'register') { form.querySelector('[name="name"]').readOnly = true; form.querySelector('[name="password"]').readOnly = true; form.querySelector('[name="confirmPassword"]').readOnly = true; }
          showFeedback(result.message + ' Mã có hiệu lực trong 1 phút.', true);
          if (resendButton) { resendButton.hidden = false; resendButton.classList.remove('hidden'); }
          startResendCooldown();
          input.focus();
        }
      } else {
        result = await authRequest(mode + '/verify', { email, password, code: String(fields.get('code') || '') });
        if (result.ok && mode === 'reset') { window.location.hash = '#/login'; return; }
      }
      if (!result.ok) { showFeedback(result.message); return; }
      if (mode === 'login' || (mode === 'register' && codeSent && result.account)) {
        window.location.hash = result.account?.role === 'admin' ? '#/admin' : readReturnTarget()?.hash || '#overview';
      }
    } catch {
      showFeedback('Không thể hoàn tất thao tác. Hãy thử lại.');
    } finally {
      busy = false;
      updateResendButton();
      if (submit.isConnected) { submit.disabled = false; submit.textContent = codeSent ? 'Xác nhận mã' : initialLabel; }
    }
  });
  resendButton?.addEventListener('click', async () => {
    if (!codeSent || busy || Date.now() < resendUntil || resendButton.disabled) return;
    busy = true;
    submit.disabled = true;
    updateResendButton();
    const fields = new FormData(form);
    const result = await authRequest(mode + '/send', {
      email: String(fields.get('email') || ''),
      name: String(fields.get('name') || ''),
      password: String(fields.get('password') || ''),
    });
    if (!result.ok) {
      showFeedback(result.message);
      busy = false;
      submit.disabled = false;
      updateResendButton();
      return;
    }
    const codeInput = form.querySelector('[name="code"]');
    codeInput.value = '';
    showFeedback(result.message + ' Mã có hiệu lực trong 1 phút.', true);
    startResendCooldown();
    codeInput.focus();
    busy = false;
    submit.disabled = false;
    updateResendButton();
  });
}
