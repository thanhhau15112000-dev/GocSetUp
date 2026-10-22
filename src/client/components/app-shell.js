import { renderTopBar, renderSidebar } from './navigation.js';
import { renderCartWidget } from './cart.js';
import { renderSearchDialog } from './search.js';

// Chrome shared by router pages: top bar, mobile drawer, cart and search dialogs around the page content.
// Pages using it must initialize navigation, cart and search (see pages/home.js).
export function renderAppShell(content, { activeHref = '' } = {}) {
  return (
    renderTopBar({ activeHref }) +
    renderSidebar() +
    content +
    renderCartWidget() +
    renderSearchDialog()
  );
}
