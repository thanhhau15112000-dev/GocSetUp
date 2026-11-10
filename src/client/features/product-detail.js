// The rating line scrolls to the reviews tab below the first screen. A hash link would trigger the router.
export function initializeReviewsJump() {
  document.querySelectorAll('[data-reviews-jump]').forEach((button) => {
    button.addEventListener('click', () => {
      document.getElementById('product-reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

export function initializeProductDetailNav(currentProduct, products = []) {
  if (!currentProduct || !products.length) return () => {};

  const currentIndex = products.findIndex((p) => p.id === currentProduct.id);
  if (currentIndex < 0) return () => {};

  const prevProduct = products[currentIndex - 1];
  const nextProduct = products[currentIndex + 1];

  function navigateTo(target) {
    if (!target) return;
    window.location.hash = '#/product/' + encodeURIComponent(target.slug);
  }

  // 1. Phím mũi tên sang trái/phải để chuyển sản phẩm
  function handleKeyDown(event) {
    const activeEl = document.activeElement;
    if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable)) {
      return;
    }

    const isSearchOpen = !document.querySelector('[data-search-dialog]')?.hidden;
    const isCartOpen = !document.querySelector('[data-cart-dialog]')?.hidden;
    if (isSearchOpen || isCartOpen) return;

    if (event.key === 'ArrowLeft' && prevProduct) {
      event.preventDefault();
      navigateTo(prevProduct);
    } else if (event.key === 'ArrowRight' && nextProduct) {
      event.preventDefault();
      navigateTo(nextProduct);
    }
  }

  // 2. Cử chỉ vuốt chạm (swipe left/right) trên khu vực chi tiết sản phẩm
  const stage = document.querySelector('.product-detail-stage');
  let startX = 0;
  let startY = 0;
  let startTime = 0;

  function handleTouchStart(event) {
    if (event.touches.length !== 1) return;
    startX = event.touches[0].clientX;
    startY = event.touches[0].clientY;
    startTime = Date.now();
  }

  function handleTouchEnd(event) {
    if (event.changedTouches.length !== 1) return;
    const endX = event.changedTouches[0].clientX;
    const endY = event.changedTouches[0].clientY;
    const diffX = endX - startX;
    const diffY = endY - startY;
    const elapsed = Date.now() - startTime;

    if (elapsed < 600 && Math.abs(diffX) > 40 && Math.abs(diffX) > Math.abs(diffY) * 1.4) {
      if (diffX < 0 && nextProduct) {
        navigateTo(nextProduct);
      } else if (diffX > 0 && prevProduct) {
        navigateTo(prevProduct);
      }
    }
  }

  window.addEventListener('keydown', handleKeyDown);
  if (stage) {
    stage.addEventListener('touchstart', handleTouchStart, { passive: true });
    stage.addEventListener('touchend', handleTouchEnd, { passive: true });
  }

  return function cleanup() {
    window.removeEventListener('keydown', handleKeyDown);
    if (stage) {
      stage.removeEventListener('touchstart', handleTouchStart);
      stage.removeEventListener('touchend', handleTouchEnd);
    }
  };
}
