import { escapeHtml } from '../utils/html.js';
import { formatPrice, getPayablePrice } from '../utils/pricing.js';
import { renderSaleBadge } from '../components/products.js';
import { queueSetupChatPrompt, verifySetupChatAccess } from './setup-chat.js';
import { rememberReturnTarget } from './return-target.js';
import { getSession } from './auth-storage.js';

export const advisorPurposes = [
  { id: 'gaming', label: 'Gaming', categories: ['cat-gaming-mousepad', 'cat-headphones', 'cat-keyboard', 'cat-mouse', 'cat-monitor-arm', 'cat-headphone-stand', 'cat-desk-mat'] },
  { id: 'work', label: 'Làm việc', categories: ['cat-keyboard', 'cat-cable-management', 'cat-headphone-stand', 'cat-desk-mat', 'cat-laptop-stand', 'cat-monitor-riser', 'cat-webcam', 'cat-tumbler'] },
  { id: 'creator', label: 'Sáng tạo', categories: ['cat-webcam', 'cat-headphones', 'cat-headphone-stand', 'cat-keyboard', 'cat-desk-mat', 'cat-cable-management'] },
];
export const defaultPurpose = 'work';
export const budgetRange = { min: 500000, max: 8000000, step: 100000 };
export const defaultBudget = 3000000;

const maxItems = 4;
const budgetCurrency = 'VND';

// Pure selection: products in priority order for the purpose, in stock and priced.
// Only VND prices are checked against the budget; other currencies are listed but not summed into it.
export function recommend(products, { purpose, budget, saleOnly }) {
  const config = advisorPurposes.find((item) => item.id === purpose) ?? advisorPurposes[0];
  const candidates = products
    .filter((product) => product.stockQuantity > 0 && product.price && config.categories.includes(product.categoryID) && (!saleOnly || product.sale))
    .sort((a, b) => config.categories.indexOf(a.categoryID) - config.categories.indexOf(b.categoryID));

  const picked = [];
  let spent = 0;
  let skippedForBudget = 0;
  candidates.forEach((product) => {
    if (picked.length >= maxItems) return;
    const price = getPayablePrice(product);
    if (spent + price.amount > budget) {
      skippedForBudget += 1;
      return;
    }
    spent += price.amount;
    picked.push(product);
  });

  return { picked, spent, skippedForBudget, candidateCount: candidates.length };
}

function renderItem(product) {
  const name = escapeHtml(product.name);
  const payable = getPayablePrice(product);
  const original = product.sale ? '<s class="text-[11px] text-muted">' + escapeHtml(formatPrice(product.price)) + '</s>' : '';

  return (
    '<li class="flex min-w-0 items-center gap-2 py-1">' +
    '<a class="shrink-0" href="#/product/' + encodeURIComponent(product.slug) + '" aria-label="Xem chi tiết ' + name + '"><img class="h-9 w-9 rounded-md border border-line bg-white object-contain p-1" src="' + escapeHtml(product.image || '') + '" alt="" loading="lazy" /></a>' +
    '<div class="min-w-0 flex-1">' +
    '<p class="truncate text-xs font-medium">' + name + '</p>' +
    '<p class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5"><span class="text-[11px] font-semibold tabular-nums">' + escapeHtml(formatPrice(payable)) + '</span>' + original + renderSaleBadge(product.sale) + '</p>' +
    '</div>' +
    '<button class="inline-flex h-7 shrink-0 items-center rounded-md border border-line px-2 text-[11px] font-medium hover:bg-panel" type="button" data-cart-add data-product-id="' + escapeHtml(product.id) + '">Thêm</button>' +
    '</li>'
  );
}

function renderTotals(result, budget) {
  if (result.picked.length === 0) return '';
  const remaining = escapeHtml(formatPrice({ amount: Math.max(0, budget - result.spent), currency: budgetCurrency }));
  const total = escapeHtml(formatPrice({ amount: result.spent, currency: budgetCurrency }));
  return '<p class="flex items-baseline justify-between gap-2 text-xs text-muted"><span><span class="lg:hidden">Còn lại</span><span class="hidden lg:inline">Còn lại trong ngân sách</span></span><span class="shrink-0 tabular-nums text-ink">' + remaining + '</span></p>' +
    '<p class="flex items-baseline justify-between gap-2 text-sm"><span class="text-muted">Tạm tính</span><span class="shrink-0 font-semibold tabular-nums">' + total + '</span></p>';
}

export function initializeAdvisor(products) {
  const section = document.querySelector('#advisor');
  const form = section?.querySelector('#advisor-form');
  const list = section?.querySelector('[data-advisor-list]');
  const totalsBox = section?.querySelector('[data-advisor-totals]');
  const countBadge = section?.querySelector('[data-advisor-count]');
  const summary = section?.querySelector('[data-advisor-summary]');
  const budgetInput = section?.querySelector('#advisor-budget');
  const budgetValue = section?.querySelector('#advisor-budget-value');
  const chatForm = section?.querySelector('[data-advisor-chat-form]');
  const chatInput = chatForm?.querySelector('#advisor-chat-input');
  const chatNotice = chatForm?.querySelector('[data-advisor-chat-notice]');
  const chatSubmitButton = chatForm?.querySelector('button[type="submit"]');
  const loginDialog = section?.querySelector('[data-advisor-login-dialog]');
  if (!section || !form || !list || !totalsBox || !countBadge || !summary || !budgetInput || !budgetValue || !loginDialog) return;
  let isCheckingChatAccess = false;
  let pendingLoginPrompt = '';

  function showLoginRequired() {
    if (!loginDialog.open) loginDialog.showModal();
  }

  function handleLoginDialogCancel(event) {
    event.preventDefault();
  }

  function readState() {
    return {
      purpose: form.elements.purpose.value,
      budget: Number(budgetInput.value),
      saleOnly: form.elements.saleOnly.checked,
    };
  }

  function render() {
    const state = readState();
    const result = recommend(products, state);
    const fill = ((state.budget - budgetRange.min) / (budgetRange.max - budgetRange.min)) * 100;
    budgetInput.style.setProperty('--fill', fill + '%');
    budgetValue.textContent = formatPrice({ amount: state.budget, currency: budgetCurrency });
    countBadge.textContent = String(result.picked.length);

    const purposeLabel = advisorPurposes.find((item) => item.id === state.purpose)?.label ?? '';
    summary.textContent = result.picked.length > 0 ? 'Nhu cầu ' + purposeLabel.toLowerCase() + ', theo thứ tự ưu tiên.' : '';
    list.innerHTML = result.picked.length > 0
      ? result.picked.map(renderItem).join('')
      : '<li class="col-span-2 grid flex-1 place-items-center py-4 text-center text-xs text-muted">Chưa có sản phẩm phù hợp. Thử tăng ngân sách hoặc tắt lọc giảm giá.</li>';
    totalsBox.innerHTML = renderTotals(result, state.budget);
  }

  async function handleChatSubmit(event) {
    event.preventDefault();
    if (isCheckingChatAccess) return;
    const message = chatInput?.value.trim() ?? '';
    if (!message) {
      if (chatNotice) chatNotice.textContent = 'Nhập câu hỏi để bắt đầu trò chuyện.';
      chatInput?.focus();
      return;
    }
    if (message.length > 4000) {
      if (chatNotice) chatNotice.textContent = 'Câu hỏi tối đa 4.000 ký tự.';
      return;
    }

    const state = readState();
    const purposeLabel = advisorPurposes.find((item) => item.id === state.purpose)?.label ?? 'setup';
    const contextPrefix = [
      'Thông tin setup mình đã chọn:',
      '- Nhu cầu: ' + purposeLabel,
      '- Ngân sách: ' + formatPrice({ amount: state.budget, currency: budgetCurrency }),
      ...(state.saleOnly ? ['- Ưu tiên sản phẩm đang giảm giá.'] : []),
      '',
      'Câu hỏi: ',
    ].join('\n');
    const prompt = contextPrefix.length + message.length <= 4000 ? contextPrefix + message : message;

    isCheckingChatAccess = true;
    if (chatSubmitButton) chatSubmitButton.disabled = true;
    try {
      const access = await verifySetupChatAccess();
      if (!access.authorized) {
        if (access.unavailable) {
          if (chatNotice) chatNotice.textContent = 'Không xác minh được đăng nhập. Kiểm tra kết nối rồi thử lại.';
          return;
        }
        pendingLoginPrompt = prompt;
        showLoginRequired();
        return;
      }

      if (!queueSetupChatPrompt(prompt)) {
        if (chatNotice) chatNotice.textContent = 'Trình duyệt không lưu được câu hỏi. Thử mở Chuyên gia AI từ menu.';
        return;
      }

      if (chatInput) chatInput.value = '';
      window.location.hash = '#/setup-ai';
    } finally {
      isCheckingChatAccess = false;
      if (chatSubmitButton) chatSubmitButton.disabled = false;
    }
  }

  function handleChatInput() {
    if (chatNotice) chatNotice.textContent = '';
    if (chatInput) {
      chatInput.style.height = 'auto';
      chatInput.style.height = Math.min(chatInput.scrollHeight, 144) + 'px';
    }
  }

  function handleChatKeydown(event) {
    if (event.key !== 'Enter' || event.shiftKey) return;
    event.preventDefault();
    chatForm?.requestSubmit();
  }

  function handleLoginClick(event) {
    if (event.target.closest('[data-advisor-login-dismiss]')) {
      loginDialog.close();
      return;
    }
    const link = event.target.closest('[data-advisor-login]');
    if (!link) return;
    if (pendingLoginPrompt) queueSetupChatPrompt(pendingLoginPrompt);
    rememberReturnTarget({ hash: '#/setup-ai', productId: null });
  }

  // Hero "Hỏi chuyên gia AI" sits outside the advisor section; anonymous visitors get the login dialog instead of the chat.
  function handleAiOpenClick(event) {
    if (!event.target.closest('[data-ai-open]') || getSession()) return;
    event.preventDefault();
    pendingLoginPrompt = '';
    showLoginRequired();
  }

  form.addEventListener('input', render);
  section.addEventListener('click', handleLoginClick);
  document.addEventListener('click', handleAiOpenClick);
  const chatContainer = chatForm?.querySelector('[data-advisor-chat-container]');
  chatContainer?.addEventListener('click', () => chatInput?.focus());
  chatForm?.addEventListener('submit', handleChatSubmit);
  chatInput?.addEventListener('input', handleChatInput);
  chatInput?.addEventListener('keydown', handleChatKeydown);
  loginDialog.addEventListener('cancel', handleLoginDialogCancel);
  render();

  return function cleanupAdvisor() {
    form.removeEventListener('input', render);
    section.removeEventListener('click', handleLoginClick);
    document.removeEventListener('click', handleAiOpenClick);
    chatForm?.removeEventListener('submit', handleChatSubmit);
    chatInput?.removeEventListener('input', handleChatInput);
    chatInput?.removeEventListener('keydown', handleChatKeydown);
    loginDialog.removeEventListener('cancel', handleLoginDialogCancel);
  };
}
