import { loginAccount, loginAdmin, registerAccount } from './auth-storage.js';
import { readReturnTarget } from './return-target.js';

export function initializeAuthForm() {
  const form = document.querySelector('#auth-form');
  const feedback = document.querySelector('#auth-feedback');
  const submitButton = form?.querySelector('button[type="submit"]');

  if (!form || !feedback || !submitButton) return;

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    feedback.textContent = '';

    const formData = new FormData(form);
    const mode = form.dataset.mode;
    const email = String(formData.get('email') || '');
    const password = String(formData.get('password') || '');

    if (mode === 'register' && password !== String(formData.get('confirmPassword') || '')) {
      feedback.textContent = 'Mật khẩu nhập lại chưa khớp.';
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = 'Đang xử lý…';

    try {
      const result = mode === 'register'
        ? await registerAccount({
            name: String(formData.get('name') || ''),
            email,
            password,
          })
        : await loginAccount({ email, password });

      if (!result.ok && mode === 'login') {
        // Not a browser account: the email may be the server-configured admin account.
        const adminResult = await loginAdmin({ email, password });
        if (adminResult.ok) {
          window.location.hash = '#/admin';
          return;
        }
      }

      if (!result.ok) {
        feedback.textContent = result.message;
        return;
      }

      // Back to where the visitor was when the cart asked for an account (cart.js then adds the pending product).
      window.location.hash = readReturnTarget()?.hash || '#overview';
    } catch {
      feedback.textContent = 'Không thể hoàn tất thao tác. Hãy thử lại.';
    } finally {
      if (submitButton.isConnected) {
        submitButton.disabled = false;
        submitButton.textContent = mode === 'register' ? 'Tạo tài khoản' : 'Đăng nhập';
      }
    }
  });
}
