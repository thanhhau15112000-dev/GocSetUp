import { renderStorefrontPage } from '../components/storefront-page.js';
import { renderProductDetail } from '../components/product-detail.js';
import { renderAuthPage } from '../components/auth-page.js';
import { renderSetupChatPage } from '../components/setup-chat.js';
import { renderStudioPage } from '../components/studio.js';
import { renderAccountPage } from '../components/account-page.js';
import { renderAdminPage } from '../components/admin-page.js';
import { initializeMobileNavigation } from '../features/mobile-navigation.js';
import { initializeHorizontalScroll } from '../features/horizontal-scroll.js';
import { initializeThemeToggle } from '../features/theme.js';
import { initializeAdvisor } from '../features/advisor.js';
import { initializeSearch } from '../features/search.js';
import { initializeProductList } from '../features/product-list.js';
import { initializeCountdown } from '../features/countdown.js';
import { initializeCarousel } from '../features/carousel.js';
import { initializePlayful } from '../features/playful.js';
import { initializeAuthForm } from '../features/authentication.js';
import { getSession, hasAdminSession, logoutAccount } from '../features/auth-storage.js';
import { initializeAccountPage } from '../features/account.js';
import { renderProfilePage } from '../components/profile-page.js';
import { initializeAvatar } from '../features/avatar.js';
import { initializeAdminPage } from '../features/admin.js';
import { initializeCart, initializeCartLoginPrompt } from '../features/cart.js';
import { initializeSetupChat } from '../features/setup-chat.js';
import { initializeStudio } from '../features/studio.js';
import { initializeReviewsJump } from '../features/product-detail.js';
import { loadCatalog } from '../data/catalog.js';
import { refreshNavAvatar } from '../features/nav-avatar.js';

const app = document.querySelector('#app');
// Every page swap replaces #app's children, which also re-renders the top bar, so the account avatar is synced here.
new MutationObserver(() => refreshNavAvatar()).observe(app, { childList: true });

let activePage = '';
let cleanupNavigation = null;
let cleanupCart = null;
let cleanupScroll = null;
let cleanupAdvisor = null;
let cleanupSetupChat = null;
let cleanupStudio = null;
let cleanupSearch = null;
let cleanupProductList = null;
let cleanupCountdown = null;
let cleanupCarousel = null;
let cleanupPlayful = null;
let cleanupProductDetail = null;
let cleanupAccount = null;
let cleanupAdmin = null;
let renderVersion = 0;
let activeTransition = null;

// The storefront is a horizontal strip, so anchors scroll along the inline axis.
function scrollToAnchor(anchor, smooth) {
  if (!anchor) return;
  const target = document.getElementById(anchor);
  if (!target) return;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!smooth || reducedMotion) {
    target.scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'auto' });
  } else {
    requestAnimationFrame(function () {
      target.scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'smooth' });
    });
  }
}

function transitionDOM(updateCallback, { transitionType = '' } = {}) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || reducedMotion || !activePage) {
    delete document.documentElement.dataset.productTransition;
    updateCallback();
    return;
  }

  if (transitionType) {
    document.documentElement.dataset.productTransition = transitionType;
  } else {
    delete document.documentElement.dataset.productTransition;
  }

  try {
    const transition = document.startViewTransition(updateCallback);
    activeTransition = transition;
    // `ready` rejects when the animation is skipped (a newer navigation, or a hidden tab); the DOM update still runs.
    transition.ready.catch(() => {});
    transition.finished.finally(() => {
      if (activeTransition === transition) {
        delete document.documentElement.dataset.productTransition;
        activeTransition = null;
      }
    });
  } catch {
    delete document.documentElement.dataset.productTransition;
    updateCallback();
  }
}

// Placeholder shaped like the hero while the catalog loads.
function renderLoadingSkeleton() {
  return (
    '<main class="min-h-dvh px-4 pb-12 pt-20 sm:px-6" aria-busy="true" aria-live="polite">' +
    '<span class="sr-only">Đang tải danh mục…</span>' +
    '<div class="grid h-[calc(100dvh-8rem)] grid-rows-[minmax(0,1fr)_auto] gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:grid-rows-1 lg:gap-8" aria-hidden="true">' +
    '<div class="flex flex-col justify-end gap-3 pb-4"><div class="skeleton h-3 w-40"></div><div class="skeleton h-16 w-64 sm:h-24"></div><div class="skeleton h-16 w-64 sm:h-24"></div><div class="skeleton mt-2 h-3 w-72 max-w-full"></div><div class="mt-3 flex gap-3"><div class="skeleton h-10 w-36 rounded-full"></div><div class="skeleton h-10 w-28 rounded-full"></div></div></div>' +
    '<div class="skeleton order-first min-h-0 rounded-2xl lg:order-none"></div>' +
    '</div>' +
    '</main>'
  );
}

function renderCatalogError() {
  return (
    '<main class="grid min-h-dvh place-items-center px-5 py-16 text-center">' +
    '<section class="max-w-md"><h1 class="text-2xl font-medium tracking-[-0.03em]">Chưa tải được danh mục</h1>' +
    '<p class="mt-3 text-sm leading-6 text-muted">Kết nối tới dữ liệu sản phẩm gặp lỗi. Thử tải lại trang để tiếp tục.</p>' +
    '<button class="mt-6 min-h-11 rounded-full bg-accent px-5 text-sm font-medium text-accent-text" type="button" id="catalog-retry">Tải lại</button></section>' +
    '</main>'
  );
}

function parseRoute() {
  const [hash, query = ''] = window.location.hash.slice(1).split('?', 2);
  if (hash === '/login' || hash === 'login') return { type: 'login' };
  if (hash === '/register' || hash === 'register') return { type: 'register' };
  if (hash === '/reset' || hash === 'reset') return { type: 'reset' };
  if (hash === '/logout' || hash === 'logout') return { type: 'logout' };
  if (hash === '/setup-ai' || hash === 'setup-ai') return { type: 'setup-chat', productSlug: new URLSearchParams(query).get('product') || '' };
  if (hash === '/studio' || hash === 'studio') return { type: 'studio' };
  if (hash === '/account' || hash === 'account') return { type: 'account' };
  if (hash === '/profile' || hash === 'profile') return { type: 'profile' };
  if (hash === '/admin' || hash === 'admin') return { type: 'admin' };

  const productMatch = hash.match(/^\/product\/([^/]+)$/);
  if (productMatch) {
    try {
      return { type: 'product', slug: decodeURIComponent(productMatch[1]) };
    } catch {
      return { type: 'product', slug: '' };
    }
  }

  return { type: 'home', anchor: hash };
}

async function renderCurrentPage() {
  const currentRender = ++renderVersion;
  let route = parseRoute();
  const isLoggingOut = route.type === 'logout';
  if (isLoggingOut) {
    logoutAccount();
    window.history.replaceState(null, '', window.location.pathname + window.location.search + '#overview');
    route = { type: 'home', anchor: 'overview' };
  }
  if (route.type === 'admin' && !hasAdminSession()) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search + '#/login');
    route = { type: 'login' };
  }
  if ((route.type === 'account' || route.type === 'profile') && !getSession()) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search + '#/login');
    route = { type: 'login' };
  }

  const pageKey = route.type === 'product'
    ? 'product:' + route.slug
    : route.type === 'setup-chat' && route.productSlug
      ? 'setup-chat:product:' + route.productSlug
      : route.type;
  if (pageKey === activePage && !isLoggingOut) {
    if (route.type === 'home') scrollToAnchor(route.anchor, true);
    return;
  }

  if (cleanupNavigation) {
    cleanupNavigation();
    cleanupNavigation = null;
  }
  if (cleanupCart) {
    cleanupCart();
    cleanupCart = null;
  }
  if (cleanupScroll) {
    cleanupScroll();
    cleanupScroll = null;
  }
  if (cleanupAdvisor) {
    cleanupAdvisor();
    cleanupAdvisor = null;
  }
  if (cleanupSetupChat) {
    cleanupSetupChat();
    cleanupSetupChat = null;
  }
  if (cleanupStudio) {
    cleanupStudio();
    cleanupStudio = null;
  }
  if (cleanupSearch) {
    cleanupSearch();
    cleanupSearch = null;
  }
  if (cleanupProductList) {
    cleanupProductList();
    cleanupProductList = null;
  }
  if (cleanupCountdown) {
    cleanupCountdown();
    cleanupCountdown = null;
  }
  if (cleanupCarousel) {
    cleanupCarousel();
    cleanupCarousel = null;
  }
  if (cleanupPlayful) {
    cleanupPlayful();
    cleanupPlayful = null;
  }
  if (cleanupAccount) {
    cleanupAccount();
    cleanupAccount = null;
  }
  if (cleanupAdmin) {
    cleanupAdmin();
    cleanupAdmin = null;
  }

  if (route.type === 'login' || route.type === 'register' || route.type === 'reset') {
    transitionDOM(() => {
      app.innerHTML = renderAuthPage(route.type);
      initializeAuthForm();
    });
    activePage = pageKey;
    return;
  }

  if (route.type === 'admin') {
    transitionDOM(() => {
      app.innerHTML = renderAdminPage(getSession());
      cleanupAdmin = initializeAdminPage();
    });
    activePage = pageKey;
    return;
  }

  if (route.type === 'profile') {
    const session = getSession();
    if (!activePage) {
      app.innerHTML = renderLoadingSkeleton();
    }
    try {
      const catalog = await loadCatalog();
      if (currentRender !== renderVersion) return;
      transitionDOM(() => {
        app.innerHTML = renderProfilePage(session);
        cleanupNavigation = initializeMobileNavigation();
        cleanupCart = initializeCart(catalog.products);
        cleanupSearch = initializeSearch(catalog.products);
        cleanupAccount = initializeAvatar();
      });
    } catch {
      if (currentRender !== renderVersion) return;
      transitionDOM(() => {
        app.innerHTML = renderProfilePage(session);
        cleanupNavigation = initializeMobileNavigation();
        cleanupCart = initializeCartLoginPrompt();
        cleanupAccount = initializeAvatar();
      });
    }
    activePage = pageKey;
    return;
  }

  if (route.type === 'account') {
    const session = getSession();
    if (!activePage) {
      app.innerHTML = renderLoadingSkeleton();
    }
    try {
      const catalog = await loadCatalog();
      if (currentRender !== renderVersion) return;
      transitionDOM(() => {
        app.innerHTML = renderAccountPage(session);
        cleanupNavigation = initializeMobileNavigation();
        cleanupCart = initializeCart(catalog.products);
        cleanupSearch = initializeSearch(catalog.products);
        cleanupAccount = initializeAccountPage();
      });
    } catch {
      if (currentRender !== renderVersion) return;
      transitionDOM(() => {
        app.innerHTML = renderAccountPage(session);
        cleanupNavigation = initializeMobileNavigation();
        cleanupCart = initializeCartLoginPrompt();
        cleanupAccount = initializeAccountPage();
      });
    }
    activePage = pageKey;
    return;
  }

  if (route.type === 'setup-chat') {
    if (!activePage) {
      app.innerHTML = renderLoadingSkeleton();
    }
    try {
      const catalog = await loadCatalog();
      if (currentRender !== renderVersion) return;
      transitionDOM(() => {
        app.innerHTML = renderSetupChatPage();
        cleanupNavigation = initializeMobileNavigation();
        cleanupCart = initializeCart(catalog.products);
        cleanupSearch = initializeSearch(catalog.products);
        cleanupSetupChat = initializeSetupChat({ productSlug: route.productSlug });
      });
      activePage = pageKey;
      return;
    } catch {
      if (currentRender !== renderVersion) return;
      transitionDOM(() => {
        app.innerHTML = renderSetupChatPage();
        cleanupSetupChat = initializeSetupChat({ productSlug: route.productSlug });
        cleanupCart = initializeCartLoginPrompt();
      });
      activePage = pageKey;
      return;
    }
  }

  if (route.type === 'studio') {
    if (!activePage) {
      app.innerHTML = renderLoadingSkeleton();
    }
    try {
      const catalog = await loadCatalog();
      if (currentRender !== renderVersion) return;
      transitionDOM(() => {
        app.innerHTML = renderStudioPage();
        cleanupNavigation = initializeMobileNavigation();
        cleanupCart = initializeCart(catalog.products);
        cleanupSearch = initializeSearch(catalog.products);
        cleanupStudio = initializeStudio();
      });
      activePage = pageKey;
      return;
    } catch {
      if (currentRender !== renderVersion) return;
      transitionDOM(() => {
        app.innerHTML = renderStudioPage();
        cleanupStudio = initializeStudio();
        cleanupCart = initializeCartLoginPrompt();
      });
      activePage = pageKey;
      return;
    }
  }

  if (!activePage) {
    app.innerHTML = renderLoadingSkeleton();
  }

  try {
    const catalog = await loadCatalog();
    if (currentRender !== renderVersion) return;

    if (route.type === 'home') {
      transitionDOM(() => {
        app.innerHTML = renderStorefrontPage(catalog);
        cleanupNavigation = initializeMobileNavigation();
        cleanupCart = initializeCart(catalog.products);
        cleanupScroll = initializeHorizontalScroll();
        cleanupAdvisor = initializeAdvisor(catalog.products);
        cleanupSearch = initializeSearch(catalog.products);
        cleanupProductList = initializeProductList(catalog.products);
        cleanupCarousel = initializeCarousel();
        cleanupPlayful = initializePlayful();
      });
      activePage = pageKey;
      scrollToAnchor(route.anchor, false);
      return;
    }

    const product = catalog.products.find((item) => item.slug === route.slug || item.legacySlug === route.slug);
    transitionDOM(() => {
      app.innerHTML = renderProductDetail(product, catalog.products);
      cleanupNavigation = initializeMobileNavigation();
      cleanupCart = product ? initializeCart(catalog.products) : initializeCartLoginPrompt();
      cleanupSearch = initializeSearch(catalog.products);
      cleanupCountdown = initializeCountdown();
      cleanupPlayful = initializePlayful();
      initializeReviewsJump();
    });
    activePage = pageKey;
  } catch {
    if (currentRender !== renderVersion) return;
    transitionDOM(() => {
      app.innerHTML = renderCatalogError();
      app.querySelector('#catalog-retry')?.addEventListener('click', () => window.location.reload());
    });
    activePage = '';
  }

}

initializeThemeToggle();
window.addEventListener('hashchange', renderCurrentPage);
renderCurrentPage();
