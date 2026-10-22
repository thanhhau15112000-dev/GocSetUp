// shadcn "Command" style palette inside a native <dialog>; results are rendered by features/search.js.
export function renderSearchDialog() {
  return (
    '<dialog id="search-dialog" class="search-dialog" aria-label="Tìm kiếm sản phẩm">' +
    '<div class="flex items-center gap-2 border-b border-line px-3">' +
    '<svg class="shrink-0 text-muted" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/></svg>' +
    '<input id="search-input" class="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted" type="search" placeholder="Tìm sản phẩm, danh mục…" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="search-results" aria-autocomplete="list" />' +
    '<kbd class="shrink-0 rounded border border-line px-1.5 py-0.5 font-mono text-[10px] text-muted">Esc</kbd>' +
    '</div>' +
    '<p class="px-4 pt-3 font-mono text-[10px] uppercase tracking-[0.08em] text-muted" data-search-heading></p>' +
    '<ul id="search-results" class="max-h-[min(22rem,55dvh)] overflow-y-auto p-2" role="listbox"></ul>' +
    '<p class="border-t border-line px-4 py-2 font-mono text-[10px] uppercase tracking-[0.08em] text-muted">↑↓ chọn · Enter mở · Esc đóng</p>' +
    '</dialog>'
  );
}
