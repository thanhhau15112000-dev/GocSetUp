const params = new URLSearchParams(window.location.search);
const orderCode = (params.get('orderCode') ?? '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
const transferContent = (params.get('transferContent') ?? orderCode).trim().slice(0, 80);
const rawAmount = Number(params.get('amount'));
const amount = Number.isFinite(rawAmount) && rawAmount > 0 && rawAmount <= 1_000_000_000
  ? rawAmount
  : null;

document.querySelector('#order-code').textContent = orderCode || 'Chưa có mã đơn';
document.querySelector('#transfer-content').textContent = transferContent || 'Chưa có nội dung';
document.querySelector('#order-amount').textContent = amount === null
  ? 'Chưa có số tiền'
  : new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(amount);

// SePay webhook verification and order-state updates belong on the server, never in this page.
