import { escapeHtml } from '../utils/html.js';
import { formatPrice, getPayablePrice } from '../utils/pricing.js';
import { renderSaleBadge } from '../components/products.js';
import { queueSetupChatPrompt } from './setup-chat.js';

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
    if (price.currency === budgetCurrency) {
      if (spent + price.amount > budget) {
        skippedForBudget += 1;
        return;
      }
      spent += price.amount;
    }
    picked.push(product);
  });

  const totals = new Map();
  picked.forEach((product) => {
    const price = getPayablePrice(product);
    totals.set(price.currency, Math.round(((totals.get(price.currency) ?? 0) + price.amount) * 100) / 100);
  });

  return { picked, totals, spent, skippedForBudget, candidateCount: candidates.length };
}

function renderItem(product) {
  const name = escapeHtml(product.name);
  const payable = getPayablePrice(product);
  const original = product.sale ? '<s class="font-mono text-[11px] text-muted">' + escapeHtml(formatPrice(product.price)) + '</s>' : '';

  return (
    '<li class="flex items-center gap-3 py-2.5">' +
    '<a class="shrink-0" href="#/product/' + encodeURIComponent(product.slug) + '" aria-label="Xem chi tiết ' + name + '"><img class="h-12 w-12 rounded-md border border-line bg-white object-contain p-1" src="' + escapeHtml(product.image || '') + '" alt="" loading="lazy" /></a>' +
    '<div class="min-w-0 flex-1">' +
    '<p class="truncate text-sm font-medium">' + name + '</p>' +
    '<p class="flex flex-wrap items-center gap-x-2 gap-y-0.5"><span class="font-mono text-xs font-semibold tabular-nums">' + escapeHtml(formatPrice(payable)) + '</span>' + original + renderSaleBadge(product.sale) + '</p>' +
    '</div>' +
    '<button class="inline-flex h-8 shrink-0 items-center rounded-md border border-line px-3 text-xs font-medium hover:bg-panel" type="button" data-cart-add data-product-id="' + escapeHtml(product.id) + '">Thêm</button>' +
    '</li>'
  );
}

function renderTotals(result, budget) {
  const lines = [];
  const vnd = result.totals.get(budgetCurrency);
  if (vnd !== undefined) {
    lines.push('<p class="flex items-baseline justify-between text-sm"><span class="text-muted">Tạm tính</span><span class="font-mono font-semibold tabular-nums">' + escapeHtml(formatPrice({ amount: vnd, currency: budgetCurrency })) + '</span></p>');
    lines.push('<p class="flex items-baseline justify-between text-xs text-muted"><span>Còn lại trong ngân sách</span><span class="font-mono tabular-nums">' + escapeHtml(formatPrice({ amount: Math.max(0, budget - vnd), currency: budgetCurrency })) + '</span></p>');
  }
  result.totals.forEach((amount, currency) => {
    if (currency === budgetCurrency) return;
    lines.push('<p class="flex items-baseline justify-between text-xs text-muted"><span>Giá ngoại tệ (không tính vào ngân sách)</span><span class="font-mono tabular-nums">' + escapeHtml(formatPrice({ amount, currency })) + '</span></p>');
  });
  if (result.skippedForBudget > 0) {
    lines.push('<p class="text-xs text-muted">' + result.skippedForBudget + ' sản phẩm phù hợp nhưng vượt ngân sách.</p>');
  }
  return lines.join('');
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
  if (!section || !form || !list || !totalsBox || !countBadge || !summary || !budgetInput || !budgetValue) return;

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
      : '<li class="grid flex-1 place-items-center py-8 text-center text-sm text-muted">Chưa có sản phẩm phù hợp. Thử tăng ngân sách hoặc tắt lọc giảm giá.</li>';
    totalsBox.innerHTML = renderTotals(result, state.budget);
  }

  function handleViewClick(event) {
    const button = event.target.closest('[data-advisor-view]');
    if (!button) return;
    section.dataset.view = button.dataset.advisorView;
    section.querySelectorAll('[data-advisor-view]').forEach((item) => { item.dataset.active = String(item === button); });
  }

  function handleChatSubmit(event) {
    event.preventDefault();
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

    if (!queueSetupChatPrompt(prompt)) {
      if (chatNotice) chatNotice.textContent = 'Trình duyệt không lưu được câu hỏi. Thử mở Chuyên gia AI từ menu.';
      return;
    }

    if (chatInput) chatInput.value = '';
    window.location.hash = '#/setup-ai';
  }

  function handleChatKeydown(event) {
    if (event.target !== chatInput || event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    chatForm?.requestSubmit();
  }

  function handleChatInput() {
    if (chatNotice) chatNotice.textContent = '';
  }

  form.addEventListener('input', render);
  section.addEventListener('click', handleViewClick);
  chatForm?.addEventListener('submit', handleChatSubmit);
  chatForm?.addEventListener('keydown', handleChatKeydown);
  chatInput?.addEventListener('input', handleChatInput);
  render();

  return function cleanupAdvisor() {
    form.removeEventListener('input', render);
    section.removeEventListener('click', handleViewClick);
    chatForm?.removeEventListener('submit', handleChatSubmit);
    chatForm?.removeEventListener('keydown', handleChatKeydown);
    chatInput?.removeEventListener('input', handleChatInput);
  };
}
