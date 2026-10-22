const storageKey = 'goc-setup-after-login';
const maxAgeMs = 30 * 60 * 1000;

// Where to go (and which product to add) after the visitor signs in from the "login required" prompt.
export function rememberReturnTarget({ hash, productId }) {
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify({ hash, productId: productId ?? null, savedAt: Date.now() }));
  } catch {
    // Without storage the visitor just lands on the home page after signing in.
  }
}

export function readReturnTarget() {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(storageKey) || 'null');
    if (!saved || typeof saved.hash !== 'string' || Date.now() - saved.savedAt > maxAgeMs) return null;
    return { hash: saved.hash, productId: typeof saved.productId === 'string' ? saved.productId : null };
  } catch {
    return null;
  }
}

export function clearReturnTarget() {
  try {
    window.sessionStorage.removeItem(storageKey);
  } catch {
    // Nothing to clear.
  }
}
