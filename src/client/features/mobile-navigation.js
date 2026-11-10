export function initializeMobileNavigation() {
  const sidebar = document.querySelector('#site-sidebar');
  const backdrop = document.querySelector('#sidebar-backdrop');
  const toggle = document.querySelector('#menu-toggle');
  const closeButton = sidebar?.querySelector('[data-sidebar-close]');
  const desktopViewport = window.matchMedia('(min-width: 64rem)');

  if (!sidebar || !backdrop || !toggle) return;

  function setOpen(isOpen) {
    const open = desktopViewport.matches || isOpen;
    sidebar.dataset.open = String(open);
    sidebar.inert = !desktopViewport.matches && !open;
    sidebar.setAttribute('aria-hidden', String(!desktopViewport.matches && !open));
    toggle.setAttribute('aria-expanded', String(!desktopViewport.matches && open));
    toggle.setAttribute('aria-label', open && !desktopViewport.matches ? 'Đóng điều hướng' : 'Mở điều hướng');
    backdrop.hidden = desktopViewport.matches || !open;
    document.documentElement.style.overflow = !desktopViewport.matches && open ? 'hidden' : '';
  }

  function handleToggle() {
    setOpen(sidebar.dataset.open !== 'true');
  }

  function handleBackdropClick() {
    setOpen(false);
  }

  function handleKeydown(event) {
    if (event.key === 'Escape' && !desktopViewport.matches) setOpen(false);
  }

  function handleViewportChange() {
    setOpen(false);
  }

  toggle.addEventListener('click', handleToggle);
  closeButton?.addEventListener('click', handleBackdropClick);
  backdrop.addEventListener('click', handleBackdropClick);

  sidebar.querySelectorAll('a[href^="#"]').forEach(function (link) {
    link.addEventListener('click', function () {
      if (!desktopViewport.matches) setOpen(false);
    });
  });

  document.addEventListener('keydown', handleKeydown);
  desktopViewport.addEventListener('change', handleViewportChange);

  setOpen(false);

  return function cleanupMobileNavigation() {
    toggle.removeEventListener('click', handleToggle);
    closeButton?.removeEventListener('click', handleBackdropClick);
    backdrop.removeEventListener('click', handleBackdropClick);
    document.removeEventListener('keydown', handleKeydown);
    desktopViewport.removeEventListener('change', handleViewportChange);
    document.documentElement.style.overflow = '';
  };
}
