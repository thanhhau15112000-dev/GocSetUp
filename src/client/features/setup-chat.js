import { loadCatalog } from '../data/catalog.js';
import { getAdminToken, getAuthToken, getSession, logoutAccount } from './auth-storage.js';
import { rememberReturnTarget } from './return-target.js';
import { formatPrice, getPayablePrice } from '../utils/pricing.js';

const imageLimit = 5 * 1024 * 1024;
const messageLimit = 4000;
const maxSavedSessions = 10;
const maxSavedMessages = 24;
const sessionStoragePrefix = 'goc-setup:setup-ai-sessions:v1:';
const pendingPromptKey = 'goc-setup:advisor-prompt:v1';

export function queueSetupChatPrompt(prompt) {
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > messageLimit) return false;
  try {
    window.sessionStorage.setItem(pendingPromptKey, prompt.trim());
    return true;
  } catch {
    return false;
  }
}

function takeSetupChatPrompt() {
  try {
    const prompt = window.sessionStorage.getItem(pendingPromptKey) || '';
    window.sessionStorage.removeItem(pendingPromptKey);
    return prompt.slice(0, messageLimit);
  } catch {
    return '';
  }
}

function createId() {
  return globalThis.crypto?.randomUUID?.() ?? (Date.now().toString(36) + Math.random().toString(36).slice(2));
}

function getChatStorageKeys() {
  const account = getSession();
  const scope = encodeURIComponent(account?.email?.trim().toLowerCase() || 'guest');
  const key = sessionStoragePrefix + scope;
  return { sessions: key, active: key + ':active' };
}

function getSetupChatAuthorization() {
  const token = getAuthToken();
  if (token) return 'Bearer ' + token;
  const adminToken = getAdminToken();
  return adminToken ? 'Basic ' + adminToken : '';
}

function hasSetupChatAccess() {
  return Boolean(getSession() && getSetupChatAuthorization());
}

export async function verifySetupChatAccess() {
  if (!hasSetupChatAccess()) return { authorized: false, unavailable: false };
  const authorization = getSetupChatAuthorization();
  const endpoint = authorization.startsWith('Basic ') ? '/api/admin/collections' : '/api/auth/session';
  try {
    const response = await fetch(endpoint, {
      headers: { Accept: 'application/json', Authorization: authorization },
    });
    if (response.ok) return { authorized: true, unavailable: false };
    if (response.status === 401) {
      try { logoutAccount(); } catch {}
      return { authorized: false, unavailable: false };
    }
    return { authorized: false, unavailable: true };
  } catch {
    return { authorized: false, unavailable: true };
  }
}

function readSavedSessions(storageKey) {
  try {
    const stored = JSON.parse(window.localStorage.getItem(storageKey) || '[]');
    if (!Array.isArray(stored)) return [];
    return stored.flatMap((session) => {
      if (!session || typeof session.id !== 'string' || !Array.isArray(session.messages)) return [];
      const messages = session.messages.slice(-maxSavedMessages).flatMap((message) => {
        if (!message || !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string') return [];
        return [{
          role: message.role,
          content: message.content.slice(0, messageLimit),
          recommendations: Array.isArray(message.recommendations)
            ? message.recommendations.filter((slug) => typeof slug === 'string').slice(0, 3)
            : [],
          hadImage: message.role === 'user' && message.hadImage === true,
        }];
      });
      return [{
        id: session.id.slice(0, 100),
        title: typeof session.title === 'string' ? session.title.slice(0, 80) : 'Cuộc trò chuyện mới',
        productSlug: typeof session.productSlug === 'string' ? session.productSlug.slice(0, 120) : '',
        createdAt: Number.isFinite(session.createdAt) ? session.createdAt : Date.now(),
        updatedAt: Number.isFinite(session.updatedAt) ? session.updatedAt : Date.now(),
        messages,
      }];
    }).sort((left, right) => right.updatedAt - left.updatedAt).slice(0, maxSavedSessions);
  } catch {
    return [];
  }
}

function serializeMessages(messages) {
  return messages.slice(-maxSavedMessages).map((message) => ({
    role: message.role,
    content: message.content.slice(0, messageLimit),
    recommendations: message.role === 'assistant' && Array.isArray(message.recommendations)
      ? message.recommendations.filter((slug) => typeof slug === 'string').slice(0, 3)
      : [],
    hadImage: message.role === 'user' && (message.hadImage === true || Boolean(message.image)),
  }));
}

function selectRecentMessages(messages) {
  const selected = [];
  let totalLength = 0;
  for (const message of [...messages].reverse()) {
    if (selected.length >= 12) break;
    if (selected.length && totalLength + message.content.length > 22000) break;
    selected.unshift(message);
    totalLength += message.content.length;
  }
  return selected;
}

function readImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve({ name: file.name, dataUrl: String(reader.result), type: file.type }));
    reader.addEventListener('error', () => reject(new Error('Không đọc được ảnh này. Thử chọn ảnh khác.')));
    reader.readAsDataURL(file);
  });
}

function readAssistantText(data) {
  if (typeof data?.reply === 'string' && data.reply.trim()) return data.reply.trim();
  if (typeof data?.output_text === 'string' && data.output_text.trim()) return data.output_text.trim();
  const text = data?.output?.flatMap((item) => item.content ?? [])
    .filter((item) => item.type === 'output_text' && typeof item.text === 'string')
    .map((item) => item.text)
    .join('\n')
    .trim();
  return text || '';
}

function appendRecommendationCards(container, slugs, catalogProducts) {
  const productsBySlug = new Map(catalogProducts.map((product) => [product.slug, product]));
  const recommendations = [...new Set(slugs)]
    .map((slug) => productsBySlug.get(slug))
    .filter((product) => product && product.stockQuantity > 0)
    .slice(0, 3);
  if (!recommendations.length) return;

  const list = document.createElement('div');
  list.className = 'mt-3 grid gap-2';
  list.setAttribute('role', 'list');
  list.setAttribute('aria-label', 'Sản phẩm được AI gợi ý');

  recommendations.forEach((product) => {
    const link = document.createElement('a');
    link.className = 'flex min-w-0 items-center gap-3 rounded-xl border border-line bg-surface p-2 transition-colors hover:border-ink/30 hover:bg-panel';
    link.href = '#/product/' + encodeURIComponent(product.slug);
    link.setAttribute('aria-label', 'Xem sản phẩm ' + product.name);
    link.setAttribute('role', 'listitem');

    if (typeof product.image === 'string' && product.image) {
      const image = document.createElement('img');
      image.className = 'h-16 w-16 shrink-0 rounded-lg border border-line bg-white object-contain p-1';
      image.src = product.image;
      image.alt = product.name;
      image.loading = 'lazy';
      link.append(image);
    }

    const details = document.createElement('span');
    details.className = 'grid min-w-0 flex-1 gap-1';
    const category = document.createElement('span');
    category.className = 'truncate text-[10px] uppercase tracking-[0.06em] text-muted';
    category.textContent = product.category || 'Sản phẩm';
    const name = document.createElement('span');
    name.className = 'truncate text-sm font-medium text-ink';
    name.textContent = product.name;
    const price = document.createElement('span');
    price.className = 'text-xs font-semibold tabular-nums text-ink';
    price.textContent = formatPrice(getPayablePrice(product));
    details.append(category, name, price);

    const action = document.createElement('span');
    action.className = 'shrink-0 text-xs text-muted';
    action.textContent = 'Xem →';
    link.append(details, action);
    list.append(link);
  });

  container.append(list);
}

export function initializeSetupChat({ productSlug = '' } = {}) {
  const page = document.querySelector('.setup-chat-shell');
  const form = page?.querySelector('[data-chat-form]');
  const input = page?.querySelector('#setup-chat-input');
  const fileInput = page?.querySelector('[data-chat-file]');
  const uploadButton = page?.querySelector('[data-chat-upload]');
  const preview = page?.querySelector('[data-chat-image-preview]');
  const notice = page?.querySelector('[data-chat-notice]');
  const sendButton = page?.querySelector('[data-chat-send]');
  const feed = page?.querySelector('[data-chat-feed]');
  const empty = page?.querySelector('[data-chat-empty]');
  const productContext = page?.querySelector('[data-chat-product-context]');
  const loginDialog = page?.querySelector('[data-chat-login-dialog]');
  if (!page || !form || !input || !fileInput || !uploadButton || !preview || !notice || !sendButton || !feed || !empty || !loginDialog) return;
  const hasAccess = hasSetupChatAccess();
  sendButton.disabled = true;

  const storageKeys = getChatStorageKeys();
  const sessions = readSavedSessions(storageKeys.sessions);
  const messages = [];
  let catalogProducts = [];
  let currentProductSlug = productSlug;
  let currentSessionId = '';
  let pendingImage = null;
  let lastReferenceImage = null;
  let isSending = false;
  let active = true;
  let requestController = null;
  let hasVerifiedAccess = false;
  let isCheckingAccess = false;
  const heading = empty.querySelector('[data-chat-heading]');
  const intro = empty.querySelector('[data-chat-intro]');
  const defaultSuggestions = [...page.querySelectorAll('[data-chat-suggestion]')].map((button) => button.dataset.chatSuggestion);
  const defaultHeading = heading?.textContent ?? '';
  const defaultIntro = intro?.textContent ?? '';
  const defaultPlaceholder = input.placeholder;

  function getCurrentSession() {
    return sessions.find((session) => session.id === currentSessionId) ?? null;
  }

  function showLoginRequired() {
    sendButton.disabled = true;
    if (!loginDialog.open) loginDialog.showModal();
  }

  function requireChatAccess() {
    if (hasVerifiedAccess && hasSetupChatAccess()) return true;
    if (!hasSetupChatAccess()) showLoginRequired();
    else if (!isCheckingAccess) void verifyChatAccess();
    return false;
  }

  async function verifyChatAccess() {
    if (isCheckingAccess) return;
    if (!hasSetupChatAccess()) {
      showLoginRequired();
      return;
    }
    isCheckingAccess = true;
    const result = await verifySetupChatAccess();
    if (!active) return;
    isCheckingAccess = false;
    if (result.authorized) {
      hasVerifiedAccess = true;
      sendButton.disabled = isSending;
      setNotice('');
      const pendingPrompt = takeSetupChatPrompt();
      if (pendingPrompt) {
        startNewConversation();
        void sendMessage(pendingPrompt);
      }
      return;
    }
    hasVerifiedAccess = false;
    sendButton.disabled = true;
    if (result.unavailable) setNotice('Không xác minh được đăng nhập. Kiểm tra kết nối rồi thử lại.');
    else showLoginRequired();
  }

  function handleLoginDialogCancel(event) {
    event.preventDefault();
  }

  function writeSessions() {
    try {
      sessions.sort((left, right) => right.updatedAt - left.updatedAt);
      sessions.splice(maxSavedSessions);
      window.localStorage.setItem(storageKeys.sessions, JSON.stringify(sessions));
      window.localStorage.setItem(storageKeys.active, currentSessionId);
      renderSessionLists();
      return true;
    } catch {
      setNotice('Không lưu được lịch sử chat trên trình duyệt này.');
      return false;
    }
  }

  function saveCurrentSession(force = false) {
    if (!force && !messages.length) return;
    const now = Date.now();
    let session = getCurrentSession();
    if (!session) {
      session = {
        id: currentSessionId || createId(),
        title: 'Cuộc trò chuyện mới',
        productSlug: currentProductSlug,
        createdAt: now,
        updatedAt: now,
        messages: [],
      };
      currentSessionId = session.id;
      sessions.unshift(session);
    }

    const firstUserMessage = messages.find((message) => message.role === 'user');
    if (firstUserMessage) {
      const title = firstUserMessage.content.trim().replace(/\s+/g, ' ');
      session.title = title ? title.slice(0, 56) : 'Gửi ảnh setup';
    }
    session.productSlug = currentProductSlug;
    session.updatedAt = now;
    session.messages = serializeMessages(messages);
    writeSessions();
  }

  function applyProductContext() {
    const selectedProduct = catalogProducts.find((product) => product.slug === currentProductSlug);
    if (!selectedProduct) {
      productContext?.replaceChildren();
      productContext?.classList.add('hidden');
      if (heading) heading.textContent = defaultHeading;
      if (intro) intro.textContent = defaultIntro;
      input.placeholder = defaultPlaceholder;
      page.querySelectorAll('[data-chat-suggestion]').forEach((button, index) => {
        const suggestion = defaultSuggestions[index % defaultSuggestions.length];
        if (!suggestion) return;
        button.dataset.chatSuggestion = suggestion;
        button.textContent = suggestion;
      });
      return;
    }

    if (productContext) {
      const contextCard = document.createElement('div');
      contextCard.className = 'flex min-w-0 items-center gap-3 rounded-xl border border-line bg-surface p-2';
      if (selectedProduct.image) {
        const image = document.createElement('img');
        image.className = 'h-14 w-14 shrink-0 rounded-lg border border-line bg-white object-contain p-1';
        image.src = selectedProduct.image;
        image.alt = selectedProduct.name;
        image.loading = 'lazy';
        contextCard.append(image);
      }
      const details = document.createElement('span');
      details.className = 'grid min-w-0 gap-1';
      const category = document.createElement('span');
      category.className = 'text-[10px] uppercase tracking-[0.06em] text-muted';
      category.textContent = selectedProduct.category || 'Sản phẩm';
      const name = document.createElement('span');
      name.className = 'truncate text-sm font-medium';
      name.textContent = selectedProduct.name;
      const description = document.createElement('span');
      description.className = 'line-clamp-2 text-xs leading-5 text-muted';
      description.textContent = selectedProduct.description || 'Thông tin sản phẩm đang được cập nhật.';
      details.append(category, name, description);
      contextCard.append(details);
      productContext.replaceChildren(contextCard);
      productContext.classList.remove('hidden');
    }

    if (heading) heading.textContent = 'Bạn muốn biết gì về sản phẩm này?';
    if (intro) intro.textContent = 'Hỏi về công năng hoặc mức độ phù hợp với góc của bạn.';
    input.placeholder = 'Hỏi về công năng hoặc mức phù hợp của sản phẩm…';
    const contextSuggestions = [
      'Sản phẩm này có phù hợp nhu cầu của mình không?',
      'Sản phẩm này có điểm gì cần lưu ý?',
      'Có lựa chọn nào khác phù hợp hơn không?',
    ];
    page.querySelectorAll('[data-chat-suggestion]').forEach((button, index) => {
      const suggestion = contextSuggestions[index % contextSuggestions.length];
      button.dataset.chatSuggestion = suggestion;
      button.textContent = suggestion;
    });
  }

  function openSession(session) {
    currentSessionId = session.id;
    currentProductSlug = session.productSlug;
    messages.splice(0, messages.length, ...session.messages.map((message) => ({ ...message, image: null })));
    pendingImage = null;
    lastReferenceImage = null;
    fileInput.value = '';
    input.value = '';
    resizeInput();
    renderPreview();
    applyProductContext();
    renderMessages();
    writeSessions();
    page.querySelector('[data-chat-mobile-history]')?.closest('details')?.removeAttribute('open');
    setNotice('');
  }

  function renderSessionLists() {
    const lists = page.querySelectorAll('[data-chat-session-list]');
    const orderedSessions = [...sessions].sort((left, right) => right.updatedAt - left.updatedAt);
    const count = page.querySelector('[data-chat-session-count]');
    if (count) count.textContent = orderedSessions.length ? String(orderedSessions.length) : '';

    lists.forEach((list) => {
      list.replaceChildren();
      if (!orderedSessions.length) {
        const hint = document.createElement('p');
        hint.className = 'px-2 py-2 text-xs leading-5 text-muted';
        hint.textContent = 'Tin nhắn sẽ xuất hiện ở đây sau khi bạn chat.';
        list.append(hint);
        return;
      }

      orderedSessions.forEach((session) => {
        const row = document.createElement('div');
        row.className = 'mb-1 flex min-w-0 items-center gap-1';
        row.setAttribute('role', 'listitem');
        const open = document.createElement('button');
        open.type = 'button';
        open.dataset.chatSessionOpen = session.id;
        open.disabled = isSending;
        open.className = 'min-w-0 flex-1 rounded-lg px-2.5 py-2 text-left text-xs leading-5 transition-colors disabled:opacity-50 ' + (session.id === currentSessionId ? 'bg-panel text-ink' : 'text-muted hover:bg-panel hover:text-ink');
        open.setAttribute('aria-current', session.id === currentSessionId ? 'true' : 'false');
        const title = document.createElement('span');
        title.className = 'block truncate font-medium';
        title.textContent = session.title || 'Cuộc trò chuyện mới';
        const updated = document.createElement('span');
        updated.className = 'block text-[10px] text-muted';
        updated.textContent = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(session.updatedAt);
        open.append(title, updated);
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.dataset.chatSessionDelete = session.id;
        remove.disabled = isSending;
        remove.className = 'grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-panel hover:text-ink disabled:opacity-50';
        remove.setAttribute('aria-label', 'Xóa cuộc trò chuyện ' + (session.title || 'mới'));
        remove.title = 'Xóa cuộc trò chuyện';
        remove.textContent = '×';
        row.append(open, remove);
        list.append(row);
      });
    });
  }

  function startNewConversation() {
    currentSessionId = createId();
    currentProductSlug = productSlug;
    messages.splice(0);
    pendingImage = null;
    lastReferenceImage = null;
    fileInput.value = '';
    input.value = '';
    resizeInput();
    renderPreview();
    applyProductContext();
    renderMessages();
    saveCurrentSession(true);
    setNotice('');
    input.focus();
  }

  function deleteSession(sessionId) {
    const index = sessions.findIndex((session) => session.id === sessionId);
    if (index < 0) return;
    const wasCurrent = sessionId === currentSessionId;
    sessions.splice(index, 1);
    if (wasCurrent) {
      currentSessionId = '';
      currentProductSlug = productSlug;
      messages.splice(0);
      pendingImage = null;
      lastReferenceImage = null;
      input.value = '';
      resizeInput();
      renderPreview();
      applyProductContext();
      renderMessages();
    }
    writeSessions();
    if (!sessions.length) {
      try { window.localStorage.removeItem(storageKeys.active); } catch { /* best effort */ }
    }
  }

  const catalogPromise = loadCatalog()
    .then((catalog) => {
      catalogProducts = catalog.products;
      applyProductContext();
      if (currentProductSlug && !catalogProducts.some((product) => product.slug === currentProductSlug)) {
        setNotice('Không tìm thấy sản phẩm trong danh mục. Mình vẫn có thể tư vấn chung nhé.');
      }
      renderMessages();
    })
    .catch(() => {
      if (productSlug) setNotice('Chưa tải được thông tin sản phẩm. Bạn có thể mô tả thêm để mình tư vấn chung.');
    });

  let rememberedSessionId = '';
  try { rememberedSessionId = window.localStorage.getItem(storageKeys.active) || ''; } catch { /* storage may be disabled */ }
  const rememberedSession = sessions.find((session) => session.id === rememberedSessionId);
  const initialSession = productSlug
    ? (rememberedSession?.productSlug === productSlug ? rememberedSession : sessions.find((session) => session.productSlug === productSlug))
    : (rememberedSession ?? sessions[0]);
  if (initialSession) openSession(initialSession);
  else {
    currentSessionId = createId();
    applyProductContext();
    renderMessages();
    renderSessionLists();
  }

  function setNotice(message) {
    notice.textContent = message;
    notice.classList.toggle('text-sale', Boolean(message));
  }

  function renderPreview() {
    preview.replaceChildren();
    preview.classList.toggle('hidden', !pendingImage);
    if (!pendingImage) return;

    const row = document.createElement('div');
    row.className = 'flex w-fit max-w-full items-center gap-2 rounded-lg border border-line bg-paper p-1.5';
    const image = document.createElement('img');
    image.className = 'h-12 w-12 shrink-0 rounded-md object-cover';
    image.src = pendingImage.dataUrl;
    image.alt = 'Ảnh góc setup đã chọn';
    const name = document.createElement('span');
    name.className = 'max-w-48 truncate px-1 text-xs text-muted';
    name.textContent = pendingImage.name;
    const remove = document.createElement('button');
    remove.className = 'grid h-8 w-8 shrink-0 place-items-center rounded-md text-muted hover:bg-panel hover:text-ink';
    remove.type = 'button';
    remove.dataset.chatRemoveImage = '';
    remove.setAttribute('aria-label', 'Bỏ ảnh đã chọn');
    remove.textContent = '×';
    row.append(image, name, remove);
    preview.append(row);
  }

  function renderMessages(options = {}) {
    const { animateLast = false } = options;
    empty.classList.toggle('hidden', messages.length > 0);
    feed.classList.toggle('hidden', messages.length === 0);
    feed.replaceChildren();

    messages.forEach((message, index) => {
      const isLast = index === messages.length - 1;
      const row = document.createElement('article');
      row.className = (message.role === 'user'
        ? 'mb-6 flex justify-end'
        : 'mb-7 flex justify-start gap-3') + (animateLast && isLast ? ' chat-bubble-in' : '');
      row.dataset.messageRole = message.role;

      if (message.role === 'assistant') {
        const mark = document.createElement('span');
        mark.className = 'mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-[10px] font-semibold text-paper';
        mark.setAttribute('aria-hidden', 'true');
        mark.textContent = 'S';
        row.append(mark);
      }

      const content = document.createElement('div');
      content.className = message.role === 'user'
        ? 'max-w-[88%] rounded-xl bg-panel px-4 py-3 text-sm leading-6 sm:max-w-[78%]'
        : 'min-w-0 max-w-[88%] pt-1 text-sm leading-6 sm:max-w-[78%]';

      if (message.image) {
        const image = document.createElement('img');
        image.className = 'mb-2 max-h-64 max-w-full rounded-lg object-contain';
        image.src = message.image.dataUrl;
        image.alt = 'Ảnh góc setup được gửi';
        image.loading = 'lazy';
        content.append(image);
      } else if (message.role === 'user' && message.hadImage) {
        const imageNote = document.createElement('span');
        imageNote.className = 'mb-2 block text-xs text-muted';
        imageNote.textContent = 'Ảnh đã gửi trước đó không được lưu trong lịch sử.';
        content.append(imageNote);
      }

      const text = document.createElement('p');
      text.className = 'whitespace-pre-wrap break-words';
      text.textContent = message.content;
      content.append(text);
      if (message.role === 'assistant' && message.recommendations?.length) {
        appendRecommendationCards(content, message.recommendations, catalogProducts);
      }
      row.append(content);
      feed.append(row);
    });

    if (isSending) {
      const waiting = document.createElement('div');
      waiting.className = 'mb-5 flex items-center gap-2 pl-10 text-sm text-muted animate-pulse';
      waiting.setAttribute('role', 'status');
      const dot = document.createElement('span');
      dot.className = 'h-2 w-2 rounded-full bg-muted/60';
      dot.setAttribute('aria-hidden', 'true');
      const text = document.createElement('span');
      text.textContent = 'Đang xem xét góc setup…';
      waiting.append(dot, text);
      feed.append(waiting);
    }

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (animateLast && !prefersReduced) {
      feed.scrollTo({ top: feed.scrollHeight, behavior: 'smooth' });
    } else {
      feed.scrollTop = feed.scrollHeight;
    }
  }

  function resizeInput() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 160) + 'px';
  }

  async function sendMessage(text = input.value) {
    if (!requireChatAccess()) return;
    const content = text.trim();
    if (isSending || (!content && !pendingImage)) return;
    if (content.length > messageLimit) {
      setNotice('Tin nhắn dài quá. Rút gọn còn tối đa 4.000 ký tự nhé.');
      return;
    }

    const previousReference = lastReferenceImage;
    const image = pendingImage;
    if (image) lastReferenceImage = image;
    messages.push({ role: 'user', content, image, hadImage: Boolean(image) });
    pendingImage = null;
    input.value = '';
    resizeInput();
    renderPreview();
    setNotice('');
    isSending = true;
    sendButton.disabled = true;
    page.querySelectorAll('[data-chat-new]').forEach((button) => { button.disabled = true; });
    renderSessionLists();
    renderMessages({ animateLast: true });
    requestController = new AbortController();

    try {
      await catalogPromise;
      const authorization = getSetupChatAuthorization();
      const response = await fetch('/api/setup-chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(authorization ? { Authorization: authorization } : {}),
        },
        body: JSON.stringify({
          messages: selectRecentMessages(messages).map((message) => ({
            role: message.role,
            content: message.content,
            hadImage: message.role === 'user' && (message.hadImage === true || Boolean(message.image)),
          })),
          image: lastReferenceImage?.dataUrl ?? null,
          contextProductSlug: currentProductSlug,
        }),
        signal: requestController.signal,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(data.error || 'Chưa gửi được tin nhắn. Thử lại nhé.');
        error.status = response.status;
        throw error;
      }

      const answer = readAssistantText(data);
      if (!answer) throw new Error('AI chưa trả về nội dung. Mình thử gửi lại nhé.');
      const recommendations = Array.isArray(data.recommendations)
        ? data.recommendations.filter((slug) => typeof slug === 'string')
        : [];
      messages.push({ role: 'assistant', content: answer, recommendations });
      saveCurrentSession();
    } catch (error) {
      if (!active || error.name === 'AbortError') return;
      messages.pop();
      pendingImage = image;
      lastReferenceImage = previousReference;
      input.value = content;
      resizeInput();
      renderPreview();
      if (error.status === 401) {
        try { logoutAccount(); } catch {}
        hasVerifiedAccess = false;
        setNotice('');
        showLoginRequired();
      } else {
        setNotice(error.message || 'Mất kết nối với máy chủ tư vấn. Thử lại nhé.');
      }
    } finally {
      if (!active) return;
      isSending = false;
      sendButton.disabled = !hasVerifiedAccess || !hasSetupChatAccess();
      page.querySelectorAll('[data-chat-new]').forEach((button) => { button.disabled = false; });
      renderSessionLists();
      renderMessages({ animateLast: true });
      if (!loginDialog.open) input.focus();
    }
  }

  async function selectImage(file) {
    if (!file) return;
    if (!requireChatAccess()) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setNotice('Chọn ảnh JPG, PNG hoặc WebP nhé.');
      return;
    }
    if (file.size > imageLimit) {
      setNotice('Ảnh cần nhỏ hơn 5 MB.');
      return;
    }

    try {
      pendingImage = await readImage(file);
      setNotice('');
      renderPreview();
      input.focus();
    } catch (error) {
      setNotice(error.message);
    }
  }

  function handleClick(event) {
    const loginLink = event.target.closest('[data-chat-login]');
    if (loginLink) {
      event.preventDefault();
      rememberReturnTarget({ hash: window.location.hash, productId: null });
      loginDialog.close();
      window.location.hash = '#/login';
      return;
    }
    const deleteButton = event.target.closest('[data-chat-session-delete]');
    if (deleteButton) {
      deleteSession(deleteButton.dataset.chatSessionDelete);
      return;
    }
    const sessionButton = event.target.closest('[data-chat-session-open]');
    if (sessionButton) {
      const session = sessions.find((item) => item.id === sessionButton.dataset.chatSessionOpen);
      if (session) openSession(session);
      return;
    }
    const suggestion = event.target.closest('[data-chat-suggestion]');
    if (suggestion) {
      sendMessage(suggestion.dataset.chatSuggestion);
      return;
    }
    if (event.target.closest('[data-chat-new]')) {
      startNewConversation();
      return;
    }
    if (event.target.closest('[data-chat-remove-image]')) {
      pendingImage = null;
      renderPreview();
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    sendMessage();
  }

  function handleKeydown(event) {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      sendMessage();
    }
  }

  function handleFileChange() {
    void selectImage(fileInput.files?.[0]);
    fileInput.value = '';
  }

  function handleUploadClick() {
    if (!requireChatAccess()) return;
    fileInput.click();
  }

  function handleDrop(event) {
    if (!event.dataTransfer?.files?.length) return;
    event.preventDefault();
    if (!requireChatAccess()) return;
    void selectImage(event.dataTransfer.files[0]);
  }

  function preventFileDrag(event) {
    if (Array.from(event.dataTransfer?.types ?? []).includes('Files')) event.preventDefault();
  }

  uploadButton.addEventListener('click', handleUploadClick);
  fileInput.addEventListener('change', handleFileChange);
  form.addEventListener('submit', handleSubmit);
  form.addEventListener('keydown', handleKeydown);
  form.addEventListener('dragover', preventFileDrag);
  form.addEventListener('drop', handleDrop);
  input.addEventListener('input', resizeInput);
  page.addEventListener('click', handleClick);
  loginDialog.addEventListener('cancel', handleLoginDialogCancel);

  if (hasAccess) void verifyChatAccess();
  else showLoginRequired();

  return function cleanupSetupChat() {
    active = false;
    requestController?.abort();
    uploadButton.removeEventListener('click', handleUploadClick);
    fileInput.removeEventListener('change', handleFileChange);
    form.removeEventListener('submit', handleSubmit);
    form.removeEventListener('keydown', handleKeydown);
    form.removeEventListener('dragover', preventFileDrag);
    form.removeEventListener('drop', handleDrop);
    input.removeEventListener('input', resizeInput);
    page.removeEventListener('click', handleClick);
    loginDialog.removeEventListener('cancel', handleLoginDialogCancel);
  };
}
