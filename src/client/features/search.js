import { escapeHtml } from '../utils/html.js';
import { formatPrice, getPayablePrice } from '../utils/pricing.js';
import { renderSaleBadge } from '../components/products.js';

const maxResults = 6;

// Lowercase, strip Vietnamese diacritics so "ban phim" finds "Bàn phím".
export function normalizeText(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd');
}

// Every query word must appear in the product's name, category or description.
export function searchProducts(products, query) {
  const words = normalizeText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [...products].sort((a, b) => Number(Boolean(b.sale)) - Number(Boolean(a.sale))).slice(0, maxResults);
  }

  return products
    .filter((product) => {
      const haystack = normalizeText([product.name, product.category, product.description].join(' '));
      return words.every((word) => haystack.includes(word));
    })
    .slice(0, maxResults);
}

function renderResult(product, index) {
  const name = escapeHtml(product.name);
  return (
    '<li role="presentation">' +
    '<a id="search-option-' + index + '" class="flex items-center gap-3 rounded-lg px-2 py-2 aria-selected:bg-panel" role="option" aria-selected="false" href="#/product/' + encodeURIComponent(product.slug) + '">' +
    '<img class="h-10 w-10 shrink-0 rounded-md border border-line bg-white object-contain p-1" src="' + escapeHtml(product.image || '') + '" alt="" loading="lazy" />' +
    '<span class="min-w-0 flex-1"><span class="block truncate text-sm font-medium">' + name + '</span>' +
    '<span class="block truncate font-mono text-[10px] uppercase text-muted">' + escapeHtml(product.category) + '</span></span>' +
    '<span class="flex shrink-0 flex-col items-end gap-0.5"><span class="font-mono text-xs font-semibold tabular-nums">' + escapeHtml(formatPrice(getPayablePrice(product))) + '</span>' + renderSaleBadge(product.sale) + '</span>' +
    '</a></li>'
  );
}

export function initializeSearch(products) {
  const dialog = document.querySelector('#search-dialog');
  const input = dialog?.querySelector('#search-input');
  const list = dialog?.querySelector('#search-results');
  const heading = dialog?.querySelector('[data-search-heading]');
  if (!dialog || !input || !list || !heading) return;

  let results = [];
  let active = 0;

  function setActive(index) {
    const options = list.querySelectorAll('[role="option"]');
    if (options.length === 0) {
      input.removeAttribute('aria-activedescendant');
      return;
    }
    active = (index + options.length) % options.length;
    options.forEach((option, optionIndex) => { option.setAttribute('aria-selected', String(optionIndex === active)); });
    input.setAttribute('aria-activedescendant', options[active].id);
    options[active].scrollIntoView({ block: 'nearest' });
  }

  function render() {
    const query = input.value.trim();
    results = searchProducts(products, query);
    heading.textContent = query ? results.length + ' kết quả' : 'Gợi ý';
    list.innerHTML = results.length > 0
      ? results.map(renderResult).join('')
      : '<li class="px-3 py-8 text-center text-sm text-muted" role="presentation">Không tìm thấy sản phẩm phù hợp.</li>';
    setActive(0);
  }

  function open() {
    if (dialog.open) return;
    input.value = '';
    dialog.showModal();
    render();
    input.focus();
  }

  function handleDocumentClick(event) {
    if (event.target.closest('[data-search-open]')) open();
  }

  function handleDocumentKeydown(event) {
    const isShortcut = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
    const isSlash = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey
      && !(event.target instanceof HTMLElement && (event.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)));
    if (!isShortcut && !isSlash) return;
    if (document.querySelector('dialog[open]:not(#search-dialog)')) return;

    event.preventDefault();
    open();
  }

  function handleDialogKeydown(event) {
    if (event.key === 'ArrowDown') setActive(active + 1);
    else if (event.key === 'ArrowUp') setActive(active - 1);
    else if (event.key === 'Enter') list.querySelectorAll('[role="option"]')[active]?.click();
    else return;
    event.preventDefault();
  }

  function handleDialogClick(event) {
    // Backdrop click or choosing a result closes the palette; navigation itself is the link's hash change.
    if (event.target === dialog || event.target.closest('[role="option"]')) dialog.close();
  }

  document.addEventListener('click', handleDocumentClick);
  document.addEventListener('keydown', handleDocumentKeydown);
  dialog.addEventListener('keydown', handleDialogKeydown);
  dialog.addEventListener('click', handleDialogClick);
  input.addEventListener('input', render);

  return function cleanupSearch() {
    if (dialog.open) dialog.close();
    document.removeEventListener('click', handleDocumentClick);
    document.removeEventListener('keydown', handleDocumentKeydown);
    dialog.removeEventListener('keydown', handleDialogKeydown);
    dialog.removeEventListener('click', handleDialogClick);
    input.removeEventListener('input', render);
  };
}
